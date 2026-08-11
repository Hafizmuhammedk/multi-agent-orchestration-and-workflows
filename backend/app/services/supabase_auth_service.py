"""Server-side verification of Supabase sessions used for Google login."""

from __future__ import annotations

import base64
import json
import os
from dataclasses import dataclass
from urllib.error import HTTPError, URLError
from urllib.parse import urlparse
from urllib.request import Request, urlopen


class SupabaseLoginUnavailableError(RuntimeError):
    """Raised when Supabase login is disabled, misconfigured, or unavailable."""


class InvalidSupabaseCredentialError(ValueError):
    """Raised when Supabase did not issue a valid Google-backed session."""


@dataclass(frozen=True)
class VerifiedSupabaseIdentity:
    subject: str
    email: str
    email_is_authoritative: bool


class SupabaseAuthService:
    """Resolve an access token through Supabase Auth's verified-user endpoint."""

    _MAX_RESPONSE_BYTES = 64 * 1024

    def __init__(
        self,
        url: str = "",
        publishable_key: str = "",
        *,
        enabled: bool = False,
        timeout_seconds: float = 10,
    ) -> None:
        self.url = url.strip().rstrip("/")
        self.publishable_key = publishable_key.strip()
        self.enabled = enabled
        self.timeout_seconds = max(1, min(float(timeout_seconds), 30))

    @property
    def configured(self) -> bool:
        if not self.enabled or not self.url or not self.publishable_key:
            return False
        parsed = urlparse(self.url)
        if parsed.scheme not in {"http", "https"} or not parsed.netloc:
            return False
        if parsed.scheme == "http" and parsed.hostname not in {
            "127.0.0.1",
            "localhost",
            "::1",
        }:
            return False
        if parsed.username or parsed.password or parsed.query or parsed.fragment:
            return False
        return (
            parsed.path in {"", "/"}
            and len(self.publishable_key) <= 4096
            and self.publishable_key.isascii()
            and not any(character.isspace() for character in self.publishable_key)
            and self._is_browser_safe_key(self.publishable_key)
        )

    @staticmethod
    def _is_browser_safe_key(key: str) -> bool:
        """Reject Supabase server credentials before they can reach the browser."""
        if key.startswith("sb_publishable_"):
            return True
        if key.startswith("sb_secret_"):
            return False
        parts = key.split(".")
        if len(parts) != 3:
            return False
        try:
            payload_segment = parts[1] + "=" * (-len(parts[1]) % 4)
            payload = json.loads(
                base64.urlsafe_b64decode(payload_segment.encode("ascii")).decode(
                    "utf-8"
                )
            )
        except (ValueError, UnicodeDecodeError, json.JSONDecodeError):
            return False
        return isinstance(payload, dict) and payload.get("role") == "anon"

    @staticmethod
    def _is_google_user(payload: dict) -> bool:
        app_metadata = payload.get("app_metadata")
        if isinstance(app_metadata, dict):
            if str(app_metadata.get("provider", "")).casefold() == "google":
                return True
            providers = app_metadata.get("providers")
            if isinstance(providers, list) and any(
                str(provider).casefold() == "google" for provider in providers
            ):
                return True

        identities = payload.get("identities")
        return isinstance(identities, list) and any(
            isinstance(identity, dict)
            and str(identity.get("provider", "")).casefold() == "google"
            for identity in identities
        )

    def verify_google_access_token(self, access_token: str) -> VerifiedSupabaseIdentity:
        if not self.configured:
            raise SupabaseLoginUnavailableError("Google login is not configured")
        if (
            not access_token
            or len(access_token) > 8192
            or not access_token.isascii()
            or any(character.isspace() for character in access_token)
        ):
            raise InvalidSupabaseCredentialError("Invalid Supabase credential")

        request = Request(
            f"{self.url}/auth/v1/user",
            headers={
                "Accept": "application/json",
                "Authorization": f"Bearer {access_token}",
                "apikey": self.publishable_key,
            },
            method="GET",
        )
        try:
            with urlopen(request, timeout=self.timeout_seconds) as response:
                raw_payload = response.read(self._MAX_RESPONSE_BYTES + 1)
        except HTTPError as exc:
            if exc.code in {400, 401, 403}:
                raise InvalidSupabaseCredentialError(
                    "Invalid Supabase credential"
                ) from exc
            raise SupabaseLoginUnavailableError("Google login is unavailable") from exc
        except (TimeoutError, URLError, OSError) as exc:
            raise SupabaseLoginUnavailableError("Google login is unavailable") from exc

        if len(raw_payload) > self._MAX_RESPONSE_BYTES:
            raise InvalidSupabaseCredentialError("Invalid Supabase credential")
        try:
            payload = json.loads(raw_payload.decode("utf-8"))
        except (UnicodeDecodeError, json.JSONDecodeError) as exc:
            raise InvalidSupabaseCredentialError("Invalid Supabase credential") from exc
        if not isinstance(payload, dict) or not self._is_google_user(payload):
            raise InvalidSupabaseCredentialError("Invalid Supabase credential")

        subject = str(payload.get("id", "")).strip()
        email = str(payload.get("email", "")).strip()
        confirmed = bool(payload.get("email_confirmed_at") or payload.get("confirmed_at"))
        if not subject or len(subject) > 255 or not email or not confirmed:
            raise InvalidSupabaseCredentialError("Invalid Supabase credential")

        return VerifiedSupabaseIdentity(
            subject=subject,
            email=email,
            email_is_authoritative=True,
        )


try:
    _configured_timeout = float(os.getenv("SUPABASE_AUTH_TIMEOUT_SECONDS", "10"))
except ValueError:
    _configured_timeout = 10

supabase_auth_service = SupabaseAuthService(
    os.getenv("SUPABASE_URL", ""),
    os.getenv("SUPABASE_PUBLISHABLE_KEY", "")
    or os.getenv("SUPABASE_ANON_KEY", ""),
    enabled=os.getenv("SUPABASE_AUTH_ENABLED", "false").strip().lower()
    in {"1", "true", "yes", "on"},
    timeout_seconds=_configured_timeout,
)
