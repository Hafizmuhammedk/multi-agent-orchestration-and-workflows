"""Deterministic test environment configured before application imports."""

import os


def configure_test_environment() -> None:
    values = {
        "APP_ENV": "test",
        "API_AUTH_TOKEN": "",
        "IDENTITY_SIGNING_SECRET": "",
        "DATABASE_URL": "",
        "DB_HOST": "",
        "DB_USER": "",
        "DB_PASSWORD": "",
        "VALKEY_ENABLED": "false",
        "VALKEY_URL": "",
        "REDIS_ENABLED": "false",
        "REDIS_URL": "",
        "AIRTABLE_TOKEN": "",
        "AIRTABLE_BASE_ID": "",
        "GOOGLE_API_KEY": "",
        "PINECONE_API_KEY": "",
        "index_name": "",
        "LANGFUSE_ENABLED": "false",
        "LANGFUSE_CAPTURE_CONTENT": "false",
        "LANGFUSE_CAPTURE_DOCUMENT_CONTENT": "false",
    }
    os.environ.update(values)
