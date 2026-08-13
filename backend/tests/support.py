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
        "REDIS_HOST": "",
        "REDIS_PORT": "6379",
        "REDIS_DB": "0",
        "REDIS_NAMESPACE": "mentrex",
        "REDIS_ENABLED": "false",
        "REDIS_REQUIRED": "false",
        "REDIS_DEFAULT_TTL_SECONDS": "3600",
        "REDIS_CONNECT_TIMEOUT_SECONDS": "1",
        "REDIS_SOCKET_TIMEOUT_SECONDS": "1",
        "REDIS_MAX_CONNECTIONS": "0",
        "REDIS_TLS_ENABLED": "false",
        "REDIS_CA_CERT_PATH": "",
        "REDIS_CLUSTER_MODE": "false",
        "REDIS_USERNAME": "",
        "REDIS_PASSWORD": "",
        "AIRTABLE_TOKEN": "",
        "AIRTABLE_BASE_ID": "",
        "GOOGLE_API_KEY": "",
        "PINECONE_API_KEY": "",
        "index_name": "",
        "SUPABASE_AUTH_ENABLED": "false",
        "SUPABASE_URL": "",
        "SUPABASE_PUBLISHABLE_KEY": "",
        "SUPABASE_ANON_KEY": "",
        "LANGFUSE_ENABLED": "false",
        "LANGFUSE_CAPTURE_CONTENT": "false",
        "LANGFUSE_CAPTURE_DOCUMENT_CONTENT": "false",
        "STREAM_WORDS_PER_CHUNK": "3",
        "CORS_ALLOWED_ORIGINS": (
            "http://localhost:5173,http://localhost:5174,http://localhost:5175"
        ),
    }
    os.environ.update(values)
