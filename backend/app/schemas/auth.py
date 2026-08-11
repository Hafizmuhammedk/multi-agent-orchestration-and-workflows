"""Schemas for first-party account authentication."""

from typing import Annotated

from pydantic import BaseModel, StringConstraints, field_validator


EmailAddress = Annotated[
    str,
    StringConstraints(strip_whitespace=True, min_length=3, max_length=254),
]
LoginPassword = Annotated[str, StringConstraints(min_length=1, max_length=128)]
NewPassword = Annotated[str, StringConstraints(min_length=12, max_length=128)]
SupabaseAccessToken = Annotated[
    str,
    StringConstraints(strip_whitespace=True, min_length=1, max_length=8192),
]


class RegisterRequest(BaseModel):
    email: EmailAddress
    password: NewPassword

    @field_validator("password")
    @classmethod
    def reject_blank_password(cls, value: str) -> str:
        if not value.strip():
            raise ValueError("Password cannot be blank")
        return value


class LoginRequest(BaseModel):
    email: EmailAddress
    password: LoginPassword


class GoogleLoginRequest(BaseModel):
    access_token: SupabaseAccessToken


class AuthUser(BaseModel):
    id: str
    email: str
    created_at: str


class AuthConfig(BaseModel):
    google_enabled: bool
    supabase_url: str = ""
    supabase_publishable_key: str = ""
