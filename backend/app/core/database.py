"""Shared database configuration for local development and production."""

from __future__ import annotations

import os
from functools import lru_cache
from typing import Any

from agno.db.postgres import PostgresDb
from agno.db.sqlite import SqliteDb
from sqlalchemy import create_engine
from sqlalchemy.engine import Engine
from sqlalchemy.pool import NullPool

from app.core.paths import AGENT_DB_PATH, CONVERSATION_DB_PATH


def normalize_database_url(url: str) -> str:
    """Return a SQLAlchemy URL that uses the psycopg v3 driver."""
    normalized = url.strip().strip('"').strip("'")
    if normalized.startswith("postgres://"):
        return "postgresql+psycopg://" + normalized.removeprefix("postgres://")
    if normalized.startswith("postgresql://"):
        return "postgresql+psycopg://" + normalized.removeprefix("postgresql://")
    return normalized


def get_database_url() -> str:
    """Return the configured database URL, requiring PostgreSQL in production."""
    configured = normalize_database_url(os.getenv("DATABASE_URL", ""))
    if configured:
        return configured

    app_env = os.getenv("APP_ENV", "development").strip().lower()
    if app_env in {"production", "prod"}:
        raise RuntimeError("DATABASE_URL is required when APP_ENV=production")

    # Keep local development and isolated unit tests self-contained. Production
    # never reaches this fallback because DATABASE_URL is mandatory there.
    return f"sqlite+pysqlite:///{CONVERSATION_DB_PATH.as_posix()}"


def is_postgres_url(url: str) -> bool:
    return url.startswith("postgresql+") or url.startswith("postgresql://")


def create_database_engine(database_url: str | None = None) -> Engine:
    """Create the application engine with safe pooling for each backend."""
    url = normalize_database_url(database_url or get_database_url())
    if is_postgres_url(url):
        return create_engine(
            url,
            pool_pre_ping=True,
            pool_recycle=300,
        )

    return create_engine(
        url,
        connect_args={"check_same_thread": False, "timeout": 5},
        poolclass=NullPool,
    )


@lru_cache(maxsize=1)
def get_agent_database() -> Any:
    """Return one shared Agno database instance for all specialists."""
    database_url = get_database_url()
    if is_postgres_url(database_url):
        return PostgresDb(
            db_url=database_url,
            db_schema=os.getenv("AGNO_DB_SCHEMA", "ai").strip() or "ai",
            session_table="agent_sessions",
        )

    AGENT_DB_PATH.parent.mkdir(parents=True, exist_ok=True)
    return SqliteDb(db_file=str(AGENT_DB_PATH))


def close_agent_database() -> None:
    """Close the shared Agno database pool during application shutdown."""
    if not get_agent_database.cache_info().currsize:
        return
    database = get_agent_database()
    close = getattr(database, "close", None)
    if callable(close):
        close()
    get_agent_database.cache_clear()
