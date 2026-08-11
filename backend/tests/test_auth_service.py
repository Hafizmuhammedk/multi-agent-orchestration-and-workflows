import tempfile
import unittest
from datetime import datetime, timedelta, timezone
from pathlib import Path
from unittest.mock import patch

from tests.support import configure_test_environment

configure_test_environment()

from fastapi.testclient import TestClient
from sqlalchemy import update

from app.main import AUTH_SESSION_COOKIE, app
from app.services.auth_service import (
    AuthService,
    EmailAlreadyRegisteredError,
    InvalidCredentialsError,
    hash_password,
    verify_password,
)


class AuthServiceTests(unittest.TestCase):
    def test_password_hash_is_salted_and_verifiable(self):
        password = "correct horse battery staple"
        first = hash_password(password)
        second = hash_password(password)

        self.assertNotEqual(first, second)
        self.assertNotIn(password, first)
        self.assertTrue(verify_password(password, first))
        self.assertFalse(verify_password("incorrect password", first))
        self.assertFalse(verify_password(password, "invalid-hash"))

    def test_accounts_are_case_insensitive_and_sessions_are_revocable(self):
        with tempfile.TemporaryDirectory() as directory:
            database_url = f"sqlite+pysqlite:///{(Path(directory) / 'auth.db').as_posix()}"
            service = AuthService(database_url)
            try:
                user = service.register("Person@Example.com", "long secure password")
                self.assertEqual(user.email, "person@example.com")
                with self.assertRaises(EmailAlreadyRegisteredError):
                    service.register("person@example.com", "another secure password")
                authenticated = service.authenticate_credentials(
                    "PERSON@example.com",
                    "long secure password",
                )
                self.assertEqual(authenticated.id, user.id)
                with self.assertRaises(InvalidCredentialsError):
                    service.authenticate_credentials(
                        "person@example.com",
                        "incorrect password",
                    )

                token = service.create_session(user.id)
                self.assertEqual(service.authenticate_session(token).id, user.id)
                service.revoke_session(token)
                self.assertIsNone(service.authenticate_session(token))
            finally:
                service.close()

    def test_expired_session_is_rejected(self):
        with tempfile.TemporaryDirectory() as directory:
            database_url = f"sqlite+pysqlite:///{(Path(directory) / 'auth.db').as_posix()}"
            service = AuthService(database_url)
            try:
                user = service.register("person@example.com", "long secure password")
                token = service.create_session(user.id)
                with service._db.begin() as connection:
                    connection.execute(
                        update(service._sessions).values(
                            expires_at=(
                                datetime.now(timezone.utc) - timedelta(minutes=1)
                            ).isoformat()
                        )
                    )
                self.assertIsNone(service.authenticate_session(token))
            finally:
                service.close()


class AccountApiTests(unittest.TestCase):
    def test_login_sessions_restore_only_the_owners_conversations(self):
        with tempfile.TemporaryDirectory() as directory:
            database_url = f"sqlite+pysqlite:///{(Path(directory) / 'auth.db').as_posix()}"
            service = AuthService(database_url)
            with patch("app.main.auth_service", service):
                with TestClient(app) as client:
                    origin = {"Origin": "http://localhost:5173"}
                    registered = client.post(
                        "/auth/register",
                        json={
                            "email": "owner-a@example.com",
                            "password": "long secure password a",
                        },
                        headers=origin,
                    )
                    self.assertEqual(registered.status_code, 201)
                    cookie = registered.headers["set-cookie"].lower()
                    self.assertIn("httponly", cookie)
                    self.assertIn("samesite=lax", cookie)
                    self.assertNotIn("secure", cookie)
                    owner_a = registered.json()["id"]

                    created = client.post(
                        "/conversations",
                        json={"title": "Owner A conversation"},
                        headers=origin,
                    )
                    self.assertEqual(created.status_code, 201)
                    conversation_id = created.json()["id"]

                    self.assertEqual(
                        client.post("/auth/logout", headers=origin).status_code,
                        204,
                    )
                    registered_b = client.post(
                        "/auth/register",
                        json={
                            "email": "owner-b@example.com",
                            "password": "long secure password b",
                        },
                        headers=origin,
                    )
                    self.assertEqual(registered_b.status_code, 201)
                    self.assertNotEqual(registered_b.json()["id"], owner_a)
                    owner_b_history = client.get("/conversations")
                    self.assertEqual(owner_b_history.status_code, 200)
                    self.assertNotIn(
                        conversation_id,
                        [item["id"] for item in owner_b_history.json()],
                    )
                    self.assertEqual(
                        client.get(f"/conversations/{conversation_id}").status_code,
                        404,
                    )
                    self.assertEqual(
                        client.delete(
                            f"/conversations/{conversation_id}", headers=origin
                        ).status_code,
                        404,
                    )

                    client.post("/auth/logout", headers=origin)
                    logged_in = client.post(
                        "/auth/login",
                        json={
                            "email": "OWNER-A@example.com",
                            "password": "long secure password a",
                        },
                        headers=origin,
                    )
                    self.assertEqual(logged_in.status_code, 200)
                    self.assertEqual(logged_in.json()["id"], owner_a)
                    restored = client.get("/conversations")
                    self.assertIn(
                        conversation_id,
                        [item["id"] for item in restored.json()],
                    )
                    self.assertEqual(
                        client.delete(
                            f"/conversations/{conversation_id}", headers=origin
                        ).status_code,
                        204,
                    )

    def test_invalid_login_and_untrusted_origin_are_rejected(self):
        with tempfile.TemporaryDirectory() as directory:
            database_url = f"sqlite+pysqlite:///{(Path(directory) / 'auth.db').as_posix()}"
            service = AuthService(database_url)
            with patch("app.main.auth_service", service):
                with TestClient(app) as client:
                    rejected_origin = client.post(
                        "/auth/register",
                        json={
                            "email": "person@example.com",
                            "password": "long secure password",
                        },
                        headers={"Origin": "https://untrusted.example"},
                    )
                    self.assertEqual(rejected_origin.status_code, 403)
                    invalid_login = client.post(
                        "/auth/login",
                        json={
                            "email": "missing@example.com",
                            "password": "long incorrect password",
                        },
                        headers={"Origin": "http://localhost:5173"},
                    )
                    self.assertEqual(invalid_login.status_code, 401)
                    self.assertEqual(
                        invalid_login.json(),
                        {"detail": "Invalid email or password"},
                    )

                    same_origin = client.post(
                        "/auth/register",
                        json={
                            "email": "swagger@example.com",
                            "password": "long secure password",
                        },
                        headers={"Origin": "http://testserver"},
                    )
                    self.assertEqual(same_origin.status_code, 201)

    def test_production_session_does_not_weaken_proxy_authentication(self):
        required = {
            "IDENTITY_SIGNING_SECRET": "identity-signing-secret-for-tests",
            "GROQ_API_KEY": "configured",
            "AIRTABLE_TOKEN": "configured",
            "AIRTABLE_BASE_ID": "configured",
            "GOOGLE_API_KEY": "configured",
            "PINECONE_API_KEY": "configured",
            "index_name": "configured",
        }
        with tempfile.TemporaryDirectory() as directory:
            database_url = f"sqlite+pysqlite:///{(Path(directory) / 'auth.db').as_posix()}"
            service = AuthService(database_url)
            with patch.dict("os.environ", required, clear=False), patch(
                "app.main.auth_service", service
            ), patch("app.main.APP_ENV", "production"), patch(
                "app.main.API_AUTH_TOKEN", "backend-token"
            ), patch(
                "app.main.IDENTITY_SIGNING_SECRET",
                "identity-signing-secret-for-tests",
            ):
                with TestClient(app) as client:
                    origin = {"Origin": "http://localhost:5173"}
                    registered = client.post(
                        "/auth/register",
                        json={
                            "email": "production@example.com",
                            "password": "long secure password",
                        },
                        headers=origin,
                    )
                    self.assertEqual(registered.status_code, 201)
                    self.assertEqual(client.get("/conversations").status_code, 200)

                    client.cookies.set(AUTH_SESSION_COOKIE, "invalid-session")
                    self.assertEqual(client.get("/conversations").status_code, 401)


if __name__ == "__main__":
    unittest.main()
