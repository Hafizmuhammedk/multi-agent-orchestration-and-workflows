"""Database-backed users and opaque authentication sessions."""

from __future__ import annotations

import base64
import hashlib
import hmac
import os
import re
import secrets
import threading
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone

from sqlalchemy import (
    Boolean,
    Column,
    ForeignKey,
    MetaData,
    String,
    Table,
    Text,
    delete,
    insert,
    select,
    text,
)
from sqlalchemy.engine import Engine
from sqlalchemy.exc import IntegrityError

from app.core.database import create_database_engine

_EMAIL_RE = re.compile(r"^[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]+@[A-Za-z0-9.-]+$")
_PASSWORD_SCHEME = "scrypt"
_SCRYPT_N = 2**15
_SCRYPT_R = 8
_SCRYPT_P = 1
_SCRYPT_DKLEN = 32
_SCRYPT_MAXMEM = 64 * 1024 * 1024
_MAX_SESSIONS_PER_USER = 10


class EmailAlreadyRegisteredError(ValueError):
    """Raised when registration attempts to reuse an email address."""


class InvalidCredentialsError(ValueError):
    """Raised when an email/password pair is not valid."""


class InvalidExternalIdentityError(ValueError):
    """Raised when an external identity cannot be safely linked."""


@dataclass(frozen=True)
class AuthenticatedUser:
    id: str
    email: str
    created_at: str


def normalize_email(email: str) -> str:
    """Return one conservative, case-insensitive account email key."""
    normalized = email.strip().casefold()
    if not normalized.isascii() or len(normalized) > 254:
        raise ValueError("A valid email address is required")
    if not _EMAIL_RE.fullmatch(normalized):
        raise ValueError("A valid email address is required")
    local_part, domain = normalized.rsplit("@", 1)
    if (
        len(local_part) > 64
        or len(domain) > 253
        or "." not in domain
        or domain.startswith(".")
        or domain.endswith(".")
        or ".." in domain
    ):
        raise ValueError("A valid email address is required")
    return normalized


def hash_password(password: str) -> str:
    """Hash a new password with a random salt and memory-hard scrypt."""
    if len(password) < 12 or len(password) > 128 or not password.strip():
        raise ValueError("Password must contain between 12 and 128 characters")
    salt = secrets.token_bytes(16)
    digest = hashlib.scrypt(
        password.encode("utf-8"),
        salt=salt,
        n=_SCRYPT_N,
        r=_SCRYPT_R,
        p=_SCRYPT_P,
        maxmem=_SCRYPT_MAXMEM,
        dklen=_SCRYPT_DKLEN,
    )
    return "$".join(
        (
            _PASSWORD_SCHEME,
            str(_SCRYPT_N),
            str(_SCRYPT_R),
            str(_SCRYPT_P),
            base64.urlsafe_b64encode(salt).decode("ascii"),
            base64.urlsafe_b64encode(digest).decode("ascii"),
        )
    )


def verify_password(password: str, encoded: str) -> bool:
    """Verify a password without leaking digest comparison timing."""
    try:
        scheme, raw_n, raw_r, raw_p, raw_salt, raw_digest = encoded.split("$", 5)
        if scheme != _PASSWORD_SCHEME:
            return False
        n, r, p = int(raw_n), int(raw_r), int(raw_p)
        if (n, r, p) != (_SCRYPT_N, _SCRYPT_R, _SCRYPT_P):
            return False
        salt = base64.urlsafe_b64decode(raw_salt.encode("ascii"))
        expected = base64.urlsafe_b64decode(raw_digest.encode("ascii"))
        if len(salt) != 16 or len(expected) != _SCRYPT_DKLEN:
            return False
        actual = hashlib.scrypt(
            password.encode("utf-8"),
            salt=salt,
            n=n,
            r=r,
            p=p,
            maxmem=_SCRYPT_MAXMEM,
            dklen=len(expected),
        )
    except (TypeError, ValueError):
        return False
    return hmac.compare_digest(actual, expected)


def _token_hash(token: str) -> str:
    return hashlib.sha256(token.encode("ascii")).hexdigest()


class AuthService:
    """Store users and revocable sessions in the application database."""

    def __init__(
        self,
        database_url: str | None = None,
        *,
        session_ttl_seconds: int = 7 * 24 * 60 * 60,
    ) -> None:
        self._database_url = database_url
        self.session_ttl_seconds = max(300, min(session_ttl_seconds, 30 * 24 * 60 * 60))
        self._engine: Engine | None = None
        self._lock = threading.RLock()
        self._metadata = MetaData()
        self._users = Table(
            "users",
            self._metadata,
            Column("id", String(64), primary_key=True),
            Column("email", String(254), nullable=False, unique=True, index=True),
            Column("password_hash", Text, nullable=False),
            Column("disabled", Boolean, nullable=False, default=False),
            Column("created_at", String(64), nullable=False),
        )
        self._sessions = Table(
            "auth_sessions",
            self._metadata,
            Column("token_hash", String(64), primary_key=True),
            Column(
                "user_id",
                String(64),
                ForeignKey("users.id", ondelete="CASCADE"),
                nullable=False,
                index=True,
            ),
            Column("created_at", String(64), nullable=False),
            Column("expires_at", String(64), nullable=False, index=True),
        )
        self._external_identities = Table(
            "auth_external_identities",
            self._metadata,
            Column("provider", String(32), primary_key=True),
            Column("subject", String(255), primary_key=True),
            Column(
                "user_id",
                String(64),
                ForeignKey("users.id", ondelete="CASCADE"),
                nullable=False,
                index=True,
            ),
            Column("created_at", String(64), nullable=False),
        )
        self._dummy_password_hash = hash_password("not-a-real-user-password")

    def initialize(self) -> None:
        with self._lock:
            if self._engine is not None:
                return
            engine = create_database_engine(self._database_url)
            self._metadata.create_all(engine)
            self._engine = engine
        self.delete_expired_sessions()

    def close(self) -> None:
        with self._lock:
            if self._engine is not None:
                self._engine.dispose()
                self._engine = None

    @property
    def _db(self) -> Engine:
        self.initialize()
        assert self._engine is not None
        return self._engine

    def check_health(self) -> bool:
        try:
            with self._db.connect() as connection:
                connection.execute(text("SELECT 1"))
            return True
        except Exception:
            return False

    @staticmethod
    def _user_from_row(row) -> AuthenticatedUser:
        return AuthenticatedUser(
            id=str(row["id"]),
            email=str(row["email"]),
            created_at=str(row["created_at"]),
        )

    def register(self, email: str, password: str) -> AuthenticatedUser:
        normalized_email = normalize_email(email)
        encoded_password = hash_password(password)
        user_id = str(secrets.token_hex(16))
        created_at = datetime.now(timezone.utc).isoformat()
        try:
            with self._lock, self._db.begin() as connection:
                connection.execute(
                    insert(self._users).values(
                        id=user_id,
                        email=normalized_email,
                        password_hash=encoded_password,
                        disabled=False,
                        created_at=created_at,
                    )
                )
        except IntegrityError as exc:
            raise EmailAlreadyRegisteredError("Email is already registered") from exc
        return AuthenticatedUser(user_id, normalized_email, created_at)

    def authenticate_credentials(self, email: str, password: str) -> AuthenticatedUser:
        try:
            normalized_email = normalize_email(email)
        except ValueError as exc:
            verify_password(password, self._dummy_password_hash)
            raise InvalidCredentialsError("Invalid email or password") from exc

        with self._lock, self._db.connect() as connection:
            row = connection.execute(
                select(self._users).where(self._users.c.email == normalized_email)
            ).mappings().first()
        encoded = str(row["password_hash"]) if row is not None else self._dummy_password_hash
        password_valid = verify_password(password, encoded)
        if row is None or not password_valid or bool(row["disabled"]):
            raise InvalidCredentialsError("Invalid email or password")
        return self._user_from_row(row)

    def authenticate_external_identity(
        self,
        provider: str,
        subject: str,
        email: str,
        *,
        email_is_authoritative: bool,
    ) -> AuthenticatedUser:
        """Resolve or create the local account for one verified provider identity."""
        normalized_provider = provider.strip().casefold()
        normalized_subject = subject.strip()
        if (
            not normalized_provider
            or len(normalized_provider) > 32
            or not normalized_provider.isascii()
            or not normalized_subject
            or len(normalized_subject) > 255
            or not normalized_subject.isascii()
        ):
            raise InvalidExternalIdentityError("Invalid external identity")
        normalized_email = normalize_email(email)

        for _attempt in range(2):
            try:
                with self._lock, self._db.begin() as connection:
                    identity_row = connection.execute(
                        select(
                            self._users.c.id,
                            self._users.c.email,
                            self._users.c.created_at,
                            self._users.c.disabled,
                        )
                        .join(
                            self._external_identities,
                            self._external_identities.c.user_id == self._users.c.id,
                        )
                        .where(
                            self._external_identities.c.provider
                            == normalized_provider,
                            self._external_identities.c.subject == normalized_subject,
                        )
                    ).mappings().first()
                    if identity_row is not None:
                        if bool(identity_row["disabled"]):
                            raise InvalidExternalIdentityError(
                                "External account is disabled"
                            )
                        return self._user_from_row(identity_row)

                    if not email_is_authoritative:
                        raise InvalidExternalIdentityError(
                            "External email is not verified"
                        )

                    user_row = connection.execute(
                        select(self._users).where(
                            self._users.c.email == normalized_email
                        )
                    ).mappings().first()
                    if user_row is not None:
                        if bool(user_row["disabled"]):
                            raise InvalidExternalIdentityError(
                                "External account is disabled"
                            )
                        user = self._user_from_row(user_row)
                    else:
                        user = AuthenticatedUser(
                            id=str(secrets.token_hex(16)),
                            email=normalized_email,
                            created_at=datetime.now(timezone.utc).isoformat(),
                        )
                        connection.execute(
                            insert(self._users).values(
                                id=user.id,
                                email=user.email,
                                password_hash=hash_password(secrets.token_urlsafe(32)),
                                disabled=False,
                                created_at=user.created_at,
                            )
                        )

                    connection.execute(
                        insert(self._external_identities).values(
                            provider=normalized_provider,
                            subject=normalized_subject,
                            user_id=user.id,
                            created_at=datetime.now(timezone.utc).isoformat(),
                        )
                    )
                    return user
            except IntegrityError:
                # Another worker may have created the user or identity first.
                continue
        raise RuntimeError("External account could not be linked")

    def create_session(self, user_id: str) -> str:
        token = secrets.token_urlsafe(32)
        now = datetime.now(timezone.utc)
        created_at = now.isoformat()
        expires_at = (now + timedelta(seconds=self.session_ttl_seconds)).isoformat()
        with self._lock, self._db.begin() as connection:
            connection.execute(
                insert(self._sessions).values(
                    token_hash=_token_hash(token),
                    user_id=user_id,
                    created_at=created_at,
                    expires_at=expires_at,
                )
            )
            session_rows = connection.execute(
                select(self._sessions.c.token_hash)
                .where(self._sessions.c.user_id == user_id)
                .order_by(self._sessions.c.created_at.desc())
            ).all()
            stale_hashes = [row[0] for row in session_rows[_MAX_SESSIONS_PER_USER:]]
            if stale_hashes:
                connection.execute(
                    delete(self._sessions).where(
                        self._sessions.c.token_hash.in_(stale_hashes)
                    )
                )
        return token

    def authenticate_session(self, token: str | None) -> AuthenticatedUser | None:
        if not token or len(token) > 200 or not token.isascii():
            return None
        digest = _token_hash(token)
        now = datetime.now(timezone.utc)
        with self._lock, self._db.connect() as connection:
            row = connection.execute(
                select(
                    self._users.c.id,
                    self._users.c.email,
                    self._users.c.created_at,
                    self._users.c.disabled,
                    self._sessions.c.expires_at,
                )
                .join(self._sessions, self._sessions.c.user_id == self._users.c.id)
                .where(self._sessions.c.token_hash == digest)
            ).mappings().first()
        if row is None or bool(row["disabled"]):
            return None
        try:
            expires_at = datetime.fromisoformat(str(row["expires_at"]))
        except ValueError:
            self.revoke_session(token)
            return None
        if expires_at <= now:
            self.revoke_session(token)
            return None
        return self._user_from_row(row)

    def revoke_session(self, token: str | None) -> None:
        if not token or len(token) > 200 or not token.isascii():
            return
        with self._lock, self._db.begin() as connection:
            connection.execute(
                delete(self._sessions).where(
                    self._sessions.c.token_hash == _token_hash(token)
                )
            )

    def delete_expired_sessions(self) -> None:
        now = datetime.now(timezone.utc).isoformat()
        with self._lock, self._db.begin() as connection:
            connection.execute(
                delete(self._sessions).where(self._sessions.c.expires_at <= now)
            )

    def delete_user(self, user_id: str) -> None:
        """Delete one account and its sessions for controlled cleanup workflows."""
        with self._lock, self._db.begin() as connection:
            connection.execute(
                delete(self._sessions).where(self._sessions.c.user_id == user_id)
            )
            connection.execute(
                delete(self._external_identities).where(
                    self._external_identities.c.user_id == user_id
                )
            )
            connection.execute(delete(self._users).where(self._users.c.id == user_id))


try:
    _configured_session_ttl = int(os.getenv("AUTH_SESSION_TTL_SECONDS", "604800"))
except ValueError:
    _configured_session_ttl = 604800

auth_service = AuthService(session_ttl_seconds=_configured_session_ttl)
