import os
import unittest
from unittest.mock import patch

from app.core.database import get_database_url, normalize_database_url


class DatabaseConfigurationTests(unittest.TestCase):
    def test_supabase_and_neon_urls_use_psycopg_driver(self):
        self.assertEqual(
            normalize_database_url("postgresql://user:pass@host/db"),
            "postgresql+psycopg://user:pass@host/db",
        )
        self.assertEqual(
            normalize_database_url("postgres://user:pass@host/db"),
            "postgresql+psycopg://user:pass@host/db",
        )

    def test_production_requires_database_url(self):
        with patch.dict(
            os.environ,
            {"APP_ENV": "production", "DATABASE_URL": ""},
            clear=False,
        ):
            with self.assertRaisesRegex(RuntimeError, "DATABASE_URL is required"):
                get_database_url()

    def test_configured_database_url_is_returned(self):
        with patch.dict(
            os.environ,
            {
                "APP_ENV": "production",
                "DATABASE_URL": "postgresql://user:pass@host/db?sslmode=require",
            },
            clear=False,
        ):
            self.assertEqual(
                get_database_url(),
                "postgresql+psycopg://user:pass@host/db?sslmode=require",
            )


if __name__ == "__main__":
    unittest.main()
