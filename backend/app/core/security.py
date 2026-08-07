"""Request identity helpers for owner-scoped backend data access."""

from __future__ import annotations

import hashlib
import hmac
import os
import re
from contextvars import ContextVar, Token


DEFAULT_OWNER_ID = "local"
OWNER_ID_HEADER = "X-User-ID"
OWNER_SIGNATURE_HEADER = "X-User-Signature"
_OWNER_ID_RE = re.compile(r"^[A-Za-z0-9][A-Za-z0-9._:@-]{0,127}$")
_owner_context: ContextVar[str] = ContextVar(
    "mentrex_owner_id",
    default=DEFAULT_OWNER_ID,
)


def current_owner_id() -> str:
    """Return the authenticated owner for the current request context."""
    return _owner_context.get()


def set_current_owner(owner_id: str) -> Token[str]:
    return _owner_context.set(owner_id)


def reset_current_owner(token: Token[str]) -> None:
    _owner_context.reset(token)


def normalize_owner_id(value: str | None) -> str:
    owner_id = (value or "").strip()
    if not owner_id:
        return DEFAULT_OWNER_ID
    if not _OWNER_ID_RE.fullmatch(owner_id):
        raise ValueError("Invalid user identity")
    return owner_id


def identity_signature(owner_id: str, secret: str) -> str:
    """Return the proxy signature expected for one owner identity."""
    return hmac.new(
        secret.encode("utf-8"),
        owner_id.encode("utf-8"),
        hashlib.sha256,
    ).hexdigest()


def verify_identity_signature(owner_id: str, supplied_signature: str) -> bool:
    secret = os.getenv("IDENTITY_SIGNING_SECRET", "").strip()
    if not secret or not supplied_signature:
        return False
    expected = identity_signature(owner_id, secret)
    return hmac.compare_digest(supplied_signature.strip(), expected)
