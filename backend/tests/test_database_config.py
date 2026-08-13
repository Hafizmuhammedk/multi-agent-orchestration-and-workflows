import os
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest

from tests.support import configure_test_environment

configure_test_environment()
from unittest.mock import patch

from app.core.database import (
    create_database_engine,
    database_url_from_parts,
    get_database_url,
    normalize_database_url,
)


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

    def test_production_requires_database_configuration(self):
        with patch.dict(
            os.environ,
            {"APP_ENV": "production"},
            clear=True,
        ):
            with self.assertRaisesRegex(RuntimeError, "Database configuration"):
                get_database_url()

    def test_configured_database_url_is_returned(self):
        with patch.dict(
            os.environ,
            {
                "APP_ENV": "production",
                "DATABASE_URL": "postgresql://user:pass@host/db?sslmode=require",
            },
            clear=True,
        ):
            self.assertEqual(
                get_database_url(),
                "postgresql+psycopg://user:pass@host/db?sslmode=require",
            )

    def test_separate_database_settings_build_encoded_url(self):
        with patch.dict(
            os.environ,
            {
                "APP_ENV": "production",
                "DB_HOST": "pooler.example.com",
                "DB_PORT": "5432",
                "DB_NAME": "postgres",
                "DB_USER": "postgres.project",
                "DB_PASSWORD": "special$pass?word",
                "DB_SSLMODE": "require",
            },
            clear=True,
        ):
            self.assertEqual(
                database_url_from_parts(),
                "postgresql+psycopg://postgres.project:special%24pass%3Fword@"
                "pooler.example.com:5432/postgres?sslmode=require",
            )

    def test_separate_database_settings_take_priority(self):
        with patch.dict(
            os.environ,
            {
                "DB_HOST": "pooler.example.com",
                "DB_USER": "postgres.project",
                "DB_PASSWORD": "password",
                "DATABASE_URL": "postgresql://old:old@old.example.com/old",
            },
            clear=True,
        ):
            self.assertIn("pooler.example.com", get_database_url())

    def test_incomplete_split_settings_use_legacy_url_during_transition(self):
        with patch.dict(
            os.environ,
            {
                "DB_HOST": "pooler.example.com",
                "DB_USER": "postgres.project",
                "DB_PASSWORD": "",
                "DATABASE_URL": "postgresql://legacy:pass@legacy.example.com/db",
            },
            clear=True,
        ):
            self.assertEqual(
                get_database_url(),
                "postgresql+psycopg://legacy:pass@legacy.example.com/db",
            )

    def test_split_settings_require_user_and_password(self):
        with patch.dict(
            os.environ,
            {"DB_HOST": "pooler.example.com"},
            clear=True,
        ):
            with self.assertRaisesRegex(RuntimeError, "DB_USER, DB_PASSWORD"):
                database_url_from_parts()

    def test_sqlite_engine_creates_missing_database_parent(self):
        with TemporaryDirectory() as directory:
            database_path = Path(directory) / "missing" / "runtime" / "test.db"

            engine = create_database_engine(
                f"sqlite+pysqlite:///{database_path.as_posix()}"
            )
            try:
                with engine.begin() as connection:
                    connection.exec_driver_sql("SELECT 1")
            finally:
                engine.dispose()

            self.assertTrue(database_path.is_file())


if __name__ == "__main__":
    unittest.main()
