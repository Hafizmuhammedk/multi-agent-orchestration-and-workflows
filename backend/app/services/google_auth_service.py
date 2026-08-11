"""Verification for Google Identity Services ID-token credentials."""

from __future__ import annotations

import os
from dataclasses import dataclass

from google.auth.exceptions import GoogleAuthError, TransportError
from google.auth.transport import requests
from google.oauth2 import id_token


class GoogleLoginUnavailableError(RuntimeError):
    """Raised when Google login has not been configured."""


class InvalidGoogleCredentialError(ValueError):
    """Raised when Google did not issue a valid credential for this app."""


@dataclass(frozen=True)
class VerifiedGoogleIdentity:
    subject: str
    email: str
    email_is_authoritative: bool


class GoogleAuthService:
    """Validate Google ID tokens against the configured web client ID."""

    def __init__(self, client_id: str = "", *, enabled: bool = False) -> None:
        self.client_id = client_id.strip()
        self.enabled = enabled

    @property
    def configured(self) -> bool:
        return self.enabled and bool(self.client_id)

    def verify(self, credential: str) -> VerifiedGoogleIdentity:
        if not self.configured:
            raise GoogleLoginUnavailableError("Google login is not configured")
        try:
            claims = id_token.verify_oauth2_token(
                credential,
                requests.Request(),
                self.client_id,
            )
        except TransportError as exc:
            raise GoogleLoginUnavailableError("Google login is unavailable") from exc
        except (GoogleAuthError, ValueError) as exc:
            raise InvalidGoogleCredentialError("Invalid Google credential") from exc

        subject = str(claims.get("sub", "")).strip()
        email = str(claims.get("email", "")).strip()
        email_verified = claims.get("email_verified") is True or (
            isinstance(claims.get("email_verified"), str)
            and claims["email_verified"].lower() == "true"
        )
        if not subject or len(subject) > 255 or not email or not email_verified:
            raise InvalidGoogleCredentialError("Invalid Google credential")

        hosted_domain = str(claims.get("hd", "")).strip()
        authoritative = email.casefold().endswith("@gmail.com") or bool(hosted_domain)
        return VerifiedGoogleIdentity(
            subject=subject,
            email=email,
            email_is_authoritative=authoritative,
        )


google_auth_service = GoogleAuthService(
    os.getenv("GOOGLE_AUTH_CLIENT_ID", ""),
    enabled=os.getenv("GOOGLE_AUTH_ENABLED", "false").strip().lower()
    in {"1", "true", "yes", "on"},
)
