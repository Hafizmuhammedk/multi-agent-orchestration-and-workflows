import json
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch
from urllib.error import HTTPError, URLError

from tests.support import configure_test_environment

configure_test_environment()

from fastapi.testclient import TestClient

from app.main import AUTH_SESSION_COOKIE, app
from app.services.auth_service import AuthService, InvalidExternalIdentityError
from app.services.supabase_auth_service import (
    InvalidSupabaseCredentialError,
    SupabaseAuthService,
    SupabaseLoginUnavailableError,
    VerifiedSupabaseIdentity,
)


class _FakeResponse:
    def __init__(self, payload: dict) -> None:
        self._payload = json.dumps(payload).encode("utf-8")

    def __enter__(self):
        return self

    def __exit__(self, *_args) -> None:
        return None

    def read(self, _limit: int) -> bytes:
        return self._payload


def _google_user_payload() -> dict:
    return {
        "id": "720d16ab-ae99-4ffe-a9c4-31f00d43623e",
        "email": "Person@Example.com",
        "email_confirmed_at": "2026-08-11T08:00:00Z",
        "app_metadata": {"provider": "google", "providers": ["google"]},
        "identities": [{"provider": "google"}],
    }


class SupabaseAuthServiceTests(unittest.TestCase):
    def test_configuration_requires_https_except_for_local_supabase(self):
        self.assertFalse(
            SupabaseAuthService(
                "http://project.supabase.co",
                "sb_publishable_test",
                enabled=True,
            ).configured
        )
        self.assertTrue(
            SupabaseAuthService(
                "http://127.0.0.1:54321",
                "sb_publishable_test",
                enabled=True,
            ).configured
        )
        self.assertFalse(
            SupabaseAuthService(
                "https://project.supabase.co",
                "sb_secret_server_only",
                enabled=True,
            ).configured
        )

    def test_verified_google_user_is_returned_from_supabase(self):
        service = SupabaseAuthService(
            "https://project.supabase.co",
            "sb_publishable_test",
            enabled=True,
        )
        with patch(
            "app.services.supabase_auth_service.urlopen",
            return_value=_FakeResponse(_google_user_payload()),
        ) as mocked_open:
            identity = service.verify_google_access_token("header.payload.signature")

        self.assertEqual(identity.subject, _google_user_payload()["id"])
        self.assertEqual(identity.email, "Person@Example.com")
        self.assertTrue(identity.email_is_authoritative)
        request = mocked_open.call_args.args[0]
        self.assertEqual(
            request.get_header("Authorization"),
            "Bearer header.payload.signature",
        )
        self.assertEqual(request.get_header("Apikey"), "sb_publishable_test")

    def test_non_google_and_rejected_tokens_are_invalid(self):
        service = SupabaseAuthService(
            "https://project.supabase.co",
            "sb_publishable_test",
            enabled=True,
        )
        password_user = _google_user_payload()
        password_user["app_metadata"] = {"provider": "email", "providers": ["email"]}
        password_user["identities"] = [{"provider": "email"}]
        with patch(
            "app.services.supabase_auth_service.urlopen",
            return_value=_FakeResponse(password_user),
        ), self.assertRaises(InvalidSupabaseCredentialError):
            service.verify_google_access_token("header.payload.signature")

        error = HTTPError(
            "https://project.supabase.co/auth/v1/user",
            401,
            "Unauthorized",
            None,
            None,
        )
        with patch(
            "app.services.supabase_auth_service.urlopen",
            side_effect=error,
        ), self.assertRaises(InvalidSupabaseCredentialError):
            service.verify_google_access_token("header.payload.signature")

    def test_configuration_and_network_failures_are_unavailable(self):
        with self.assertRaises(SupabaseLoginUnavailableError):
            SupabaseAuthService().verify_google_access_token("token")

        service = SupabaseAuthService(
            "https://project.supabase.co",
            "sb_publishable_test",
            enabled=True,
        )
        with patch(
            "app.services.supabase_auth_service.urlopen",
            side_effect=URLError("offline"),
        ), self.assertRaises(SupabaseLoginUnavailableError):
            service.verify_google_access_token("header.payload.signature")


class ExternalIdentityTests(unittest.TestCase):
    def test_verified_identity_is_stable_and_links_an_existing_email(self):
        with tempfile.TemporaryDirectory() as directory:
            database_url = f"sqlite+pysqlite:///{(Path(directory) / 'auth.db').as_posix()}"
            service = AuthService(database_url)
            try:
                password_user = service.register(
                    "person@example.com",
                    "long secure password",
                )
                google_user = service.authenticate_external_identity(
                    "supabase",
                    "supabase-user-id",
                    "PERSON@example.com",
                    email_is_authoritative=True,
                )
                repeated = service.authenticate_external_identity(
                    "supabase",
                    "supabase-user-id",
                    "changed@example.com",
                    email_is_authoritative=True,
                )
                self.assertEqual(google_user.id, password_user.id)
                self.assertEqual(repeated.id, password_user.id)
                self.assertEqual(repeated.email, "person@example.com")

                service.delete_user(password_user.id)
                recreated = service.authenticate_external_identity(
                    "supabase",
                    "supabase-user-id",
                    "person@example.com",
                    email_is_authoritative=True,
                )
                self.assertNotEqual(recreated.id, password_user.id)
            finally:
                service.close()

    def test_unverified_external_email_cannot_create_or_link_an_account(self):
        with tempfile.TemporaryDirectory() as directory:
            database_url = f"sqlite+pysqlite:///{(Path(directory) / 'auth.db').as_posix()}"
            service = AuthService(database_url)
            try:
                with self.assertRaises(InvalidExternalIdentityError):
                    service.authenticate_external_identity(
                        "supabase",
                        "supabase-user-id",
                        "person@example.com",
                        email_is_authoritative=False,
                    )
            finally:
                service.close()


class GoogleLoginApiTests(unittest.TestCase):
    def test_auth_config_exposes_only_configured_publishable_client_values(self):
        verifier = SupabaseAuthService(
            "https://project.supabase.co",
            "sb_publishable_test",
            enabled=True,
        )
        with patch("app.main.supabase_auth_service", verifier):
            with TestClient(app) as client:
                response = client.get("/auth/config")

        self.assertEqual(response.status_code, 200)
        self.assertEqual(
            response.json(),
            {
                "google_enabled": True,
                "supabase_url": "https://project.supabase.co",
                "supabase_publishable_key": "sb_publishable_test",
            },
        )

    def test_google_login_sets_backend_session_and_restores_same_owner(self):
        with tempfile.TemporaryDirectory() as directory:
            database_url = f"sqlite+pysqlite:///{(Path(directory) / 'auth.db').as_posix()}"
            service = AuthService(database_url)
            verifier = SupabaseAuthService()
            identity = VerifiedSupabaseIdentity(
                subject="720d16ab-ae99-4ffe-a9c4-31f00d43623e",
                email="person@example.com",
                email_is_authoritative=True,
            )
            with patch("app.main.auth_service", service), patch(
                "app.main.supabase_auth_service", verifier
            ), patch.object(
                verifier,
                "verify_google_access_token",
                return_value=identity,
            ):
                with TestClient(app) as client:
                    origin = {"Origin": "http://localhost:5173"}
                    logged_in = client.post(
                        "/auth/google",
                        json={"access_token": "header.payload.signature"},
                        headers=origin,
                    )
                    self.assertEqual(logged_in.status_code, 200)
                    first_user_id = logged_in.json()["id"]
                    cookie = logged_in.headers["set-cookie"].lower()
                    self.assertIn(f"{AUTH_SESSION_COOKIE}=", cookie)
                    self.assertIn("httponly", cookie)
                    self.assertEqual(client.get("/auth/me").status_code, 200)

                    client.post("/auth/logout", headers=origin)
                    logged_in_again = client.post(
                        "/auth/google",
                        json={"access_token": "another.header.signature"},
                        headers=origin,
                    )
                    self.assertEqual(logged_in_again.status_code, 200)
                    self.assertEqual(logged_in_again.json()["id"], first_user_id)

    def test_google_login_returns_safe_auth_errors(self):
        with tempfile.TemporaryDirectory() as directory:
            database_url = f"sqlite+pysqlite:///{(Path(directory) / 'auth.db').as_posix()}"
            service = AuthService(database_url)
            verifier = SupabaseAuthService()
            with patch("app.main.auth_service", service), patch(
                "app.main.supabase_auth_service", verifier
            ):
                with TestClient(app) as client:
                    origin = {"Origin": "http://localhost:5173"}
                    with patch.object(
                        verifier,
                        "verify_google_access_token",
                        side_effect=InvalidSupabaseCredentialError("secret detail"),
                    ):
                        invalid = client.post(
                            "/auth/google",
                            json={"access_token": "header.payload.signature"},
                            headers=origin,
                        )
                    self.assertEqual(invalid.status_code, 401)
                    self.assertEqual(invalid.json(), {"detail": "Invalid Google login"})

                    with patch.object(
                        verifier,
                        "verify_google_access_token",
                        side_effect=SupabaseLoginUnavailableError("secret detail"),
                    ):
                        unavailable = client.post(
                            "/auth/google",
                            json={"access_token": "header.payload.signature"},
                            headers=origin,
                        )
                    self.assertEqual(unavailable.status_code, 503)
                    self.assertEqual(
                        unavailable.json(),
                        {"detail": "Google login is unavailable"},
                    )


if __name__ == "__main__":
    unittest.main()
