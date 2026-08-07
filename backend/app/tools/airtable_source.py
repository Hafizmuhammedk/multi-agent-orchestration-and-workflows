"""
airtable_source.py - Airtable-backed knowledge access
=====================================================

Small helpers shared by Alex's course tools and Simon's Airtable-only fee lookup.
"""

from __future__ import annotations

import os
import time
from typing import Any

from dotenv import load_dotenv
from pyairtable import Api

from app.core.logger import get_logger

logger = get_logger(__name__)

load_dotenv()

_CACHE_TTL_SECONDS = 300
_CACHE: dict[str, tuple[float, list[dict[str, Any]]]] = {}


def airtable_enabled() -> bool:
    return bool(os.getenv("AIRTABLE_TOKEN") and os.getenv("AIRTABLE_BASE_ID"))


def get_records(
    table_env: str,
    default_tables: tuple[str, ...],
    *,
    cache_ttl_seconds: float = _CACHE_TTL_SECONDS,
) -> list[dict[str, Any]]:
    """Return Airtable records from the first configured table that responds."""
    if not airtable_enabled():
        return []

    token = os.getenv("AIRTABLE_TOKEN", "")
    base_id = os.getenv("AIRTABLE_BASE_ID", "")
    table_names = _table_names(table_env, default_tables)

    try:
        timeout_seconds = max(1, int(os.getenv("AIRTABLE_TIMEOUT_SECONDS", "10")))
    except ValueError:
        timeout_seconds = 10
    api = Api(token, timeout=(timeout_seconds, timeout_seconds))

    for table_name in table_names:
        cache_key = f"{base_id}:{table_name}"
        cached = _CACHE.get(cache_key)
        if cached and time.time() - cached[0] < cache_ttl_seconds:
            return cached[1]

        try:
            records = api.table(base_id, table_name).all()
            fields = [record.get("fields", {}) for record in records]
            _CACHE[cache_key] = (time.time(), fields)
            logger.info("Fetched %d Airtable rows from %s", len(fields), table_name)
            return fields
        except Exception as exc:
            if _is_auth_error(exc):
                logger.error(
                    "Airtable authentication failed. Check the configured token and base access."
                )
                return []
            logger.warning("Airtable table %r could not be read: %s", table_name, exc)

    return []


def field_value(fields: dict[str, Any], *names: str) -> Any:
    """Case/spacing-insensitive field lookup for Airtable records."""
    normalized = {_normalize_name(key): value for key, value in fields.items()}
    for name in names:
        value = normalized.get(_normalize_name(name))
        if value not in (None, ""):
            return value
    return None


def text_value(fields: dict[str, Any], *names: str) -> str:
    value = field_value(fields, *names)
    if value is None:
        return ""
    if isinstance(value, list):
        return ", ".join(str(item) for item in value if item not in (None, ""))
    return str(value).strip()


def normalize_token(value: str) -> str:
    return " ".join(value.replace("&", "and").replace("-", " ").replace("_", " ").lower().split())


def split_aliases(value: Any) -> list[str]:
    if value is None:
        return []
    if isinstance(value, list):
        return [str(item).strip() for item in value if str(item).strip()]
    return [item.strip() for item in str(value).split(",") if item.strip()]


def strip_frontmatter(content: str) -> str:
    lines = content.splitlines()
    if lines and lines[0].strip() == "---":
        for index, line in enumerate(lines[1:], 1):
            if line.strip() == "---":
                return "\n".join(lines[index + 1 :]).strip()
    return content.strip()


def _table_names(table_env: str, default_tables: tuple[str, ...]) -> tuple[str, ...]:
    configured = os.getenv(table_env, "")
    names = [name.strip() for name in configured.split(",") if name.strip()]
    names.extend(default_tables)
    deduped = list(dict.fromkeys(names))
    return tuple(deduped)


def _normalize_name(value: str) -> str:
    return "".join(ch for ch in value.lower() if ch.isalnum())


def _is_auth_error(exc: Exception) -> bool:
    message = str(exc)
    return "401" in message or "AUTHENTICATION_REQUIRED" in message
