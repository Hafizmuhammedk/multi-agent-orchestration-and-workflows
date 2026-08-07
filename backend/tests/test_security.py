import os
import unittest
from unittest.mock import patch

from tests.support import configure_test_environment

configure_test_environment()

from fastapi.testclient import TestClient

from app.core.security import identity_signature
from app.main import app


class ProductionIdentityTests(unittest.TestCase):
    def test_production_requires_signed_owner_identity(self):
        secret = "identity-signing-secret-for-tests"
        required = {
            "IDENTITY_SIGNING_SECRET": secret,
            "GROQ_API_KEY": "configured",
            "AIRTABLE_TOKEN": "configured",
            "AIRTABLE_BASE_ID": "configured",
            "GOOGLE_API_KEY": "configured",
            "PINECONE_API_KEY": "configured",
            "index_name": "configured",
        }
        headers = {
            "X-API-Key": "backend-token",
            "X-User-ID": "owner-a",
            "X-User-Signature": identity_signature("owner-a", secret),
        }
        with patch.dict(os.environ, required, clear=False), patch(
            "app.main.APP_ENV", "production"
        ), patch("app.main.API_AUTH_TOKEN", "backend-token"), patch(
            "app.main.IDENTITY_SIGNING_SECRET", secret
        ):
            with TestClient(app) as client:
                self.assertEqual(
                    client.get(
                        "/conversations",
                        headers={"X-API-Key": "backend-token", "X-User-ID": "owner-a"},
                    ).status_code,
                    401,
                )
                self.assertEqual(
                    client.get("/conversations", headers=headers).status_code,
                    200,
                )
