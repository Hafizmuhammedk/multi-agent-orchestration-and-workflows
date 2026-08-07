"""Optional Valkey integration for backend caching and durable shared memory.

The ``RedisService`` and ``redis_service`` aliases remain for compatibility with
older deployments. New code should use ``ValkeyService``, ``valkey_service``,
and the ``VALKEY_*`` environment variables.
"""

from __future__ import annotations

import json
import os
import time
from typing import Any
from urllib.parse import urlparse

from app.core.logger import get_logger

logger = get_logger(__name__)

try:
    import valkey
    from valkey.cluster import ValkeyCluster
    from valkey.exceptions import ValkeyClusterException, ValkeyError
except ImportError:  # pragma: no cover - depends on optional runtime package
    valkey = None
    ValkeyCluster = None
    ValkeyClusterException = Exception
    ValkeyError = Exception


def _env_value(name: str, legacy_name: str | None = None) -> str | None:
    value = os.getenv(name)
    if value is None and legacy_name:
        value = os.getenv(legacy_name)
    return value


def _env_bool(name: str, default: bool, legacy_name: str | None = None) -> bool:
    value = _env_value(name, legacy_name)
    if value is None:
        return default
    return value.strip().lower() not in {"0", "false", "no", "off"}


def _env_int(name: str, default: int, legacy_name: str | None = None) -> int:
    value = _env_value(name, legacy_name)
    if not value:
        return default
    try:
        return int(value)
    except ValueError:
        logger.warning("Invalid integer for %s=%r; using %d", name, value, default)
        return default


def _normalize_valkey_url(url: str) -> str:
    """Translate legacy redis-py URL schemes to valkey-py schemes."""
    if url.startswith("redis://"):
        return "valkey://" + url.removeprefix("redis://")
    if url.startswith("rediss://"):
        return "valkeys://" + url.removeprefix("rediss://")
    return url


class ValkeyService:
    """Small Valkey facade that degrades cleanly when Valkey is unavailable."""

    def __init__(self) -> None:
        configured_url = (_env_value("VALKEY_URL", "REDIS_URL") or "").strip()
        self.url = _normalize_valkey_url(configured_url)
        self.namespace = (
            (_env_value("VALKEY_NAMESPACE", "REDIS_NAMESPACE") or "mentrex").strip()
            or "mentrex"
        )
        self.enabled = _env_bool("VALKEY_ENABLED", bool(self.url), "REDIS_ENABLED")
        self.default_ttl_seconds = _env_int(
            "VALKEY_DEFAULT_TTL_SECONDS",
            3600,
            "REDIS_DEFAULT_TTL_SECONDS",
        )
        host = (urlparse(self.url).hostname or "").lower()
        self.aws_serverless = ".serverless." in host and host.endswith(
            ".cache.amazonaws.com"
        )
        self.cluster_mode = _env_bool(
            "VALKEY_CLUSTER_MODE",
            self.aws_serverless,
            "REDIS_CLUSTER_MODE",
        )
        self._client: Any | None = None
        self._next_retry_at = 0.0

    @property
    def available(self) -> bool:
        return self._client is not None

    def connect(self) -> bool:
        if not self.enabled:
            return False
        if self._client is not None:
            return True
        now = time.monotonic()
        if now < self._next_retry_at:
            return False

        if valkey is None or ValkeyCluster is None:
            logger.warning("Valkey package is not installed; Valkey caching disabled")
            return False
        if not self.url:
            logger.info("VALKEY_URL is not configured; Valkey caching disabled")
            return False
        if self.aws_serverless and urlparse(self.url).scheme != "valkeys":
            logger.warning(
                "AWS ElastiCache Serverless requires a valkeys:// TLS URL; "
                "Valkey caching disabled"
            )
            return False

        try:
            client_type = ValkeyCluster if self.cluster_mode else valkey.Valkey
            client = client_type.from_url(
                self.url,
                decode_responses=True,
                socket_connect_timeout=1,
                socket_timeout=1,
                health_check_interval=30,
            )
            client.ping()
        except (ValkeyError, ValkeyClusterException, ValueError) as exc:
            self._next_retry_at = now + 30
            logger.warning("Valkey is unavailable; continuing without cache: %s", exc)
            return False

        self._client = client
        logger.info(
            "Valkey connected - namespace=%s, cluster_mode=%s",
            self.namespace,
            self.cluster_mode,
        )
        return True

    def close(self) -> None:
        if self._client is None:
            return
        try:
            self._client.close()
        except ValkeyError as exc:
            logger.warning("Valkey close failed: %s", exc)
        finally:
            self._client = None

    def key(self, *parts: str) -> str:
        safe_parts = [str(part).replace(" ", "_") for part in parts if part]
        return ":".join([self.namespace, *safe_parts])

    def get_json(self, key: str) -> Any | None:
        if not self.connect():
            return None
        try:
            raw = self._client.get(key)
            return json.loads(raw) if raw else None
        except (ValkeyError, json.JSONDecodeError) as exc:
            logger.warning("Valkey get failed for key=%s: %s", key, exc)
            return None

    def set_json(
        self,
        key: str,
        value: Any,
        ttl_seconds: int | None = None,
    ) -> None:
        if not self.connect():
            return
        ttl = ttl_seconds if ttl_seconds is not None else self.default_ttl_seconds
        try:
            payload = json.dumps(value, separators=(",", ":"), sort_keys=True)
            self._client.set(key, payload, ex=ttl if ttl > 0 else None)
        except (TypeError, ValkeyError) as exc:
            logger.warning("Valkey set failed for key=%s: %s", key, exc)

    def delete(self, *keys: str) -> None:
        if not keys or not self.connect():
            return
        try:
            for key in keys:
                self._client.delete(key)
        except ValkeyError as exc:
            logger.warning("Valkey delete failed: %s", exc)

    def delete_required(self, *keys: str) -> None:
        """Delete keys or raise when an enabled cache cannot be reached."""
        if not keys or not self.enabled:
            return
        if not self.connect():
            raise RuntimeError("Valkey cleanup is unavailable")
        try:
            for key in keys:
                self._client.delete(key)
        except ValkeyError as exc:
            raise RuntimeError("Valkey cleanup failed") from exc

    def delete_pattern(self, pattern: str) -> None:
        if not self.connect():
            return
        try:
            for key in self._client.scan_iter(match=pattern, count=100):
                self._client.delete(key)
        except ValkeyError as exc:
            logger.warning("Valkey delete pattern failed for pattern=%s: %s", pattern, exc)

    def delete_pattern_required(self, pattern: str) -> None:
        """Delete a key pattern or raise when an enabled cache is unavailable."""
        if not self.enabled:
            return
        if not self.connect():
            raise RuntimeError("Valkey cleanup is unavailable")
        try:
            for key in self._client.scan_iter(match=pattern, count=100):
                self._client.delete(key)
        except ValkeyError as exc:
            raise RuntimeError("Valkey cleanup failed") from exc

    def increment_with_ttl(self, key: str, ttl_seconds: int) -> int | None:
        """Increment a shared counter and set its first-write expiry."""
        if not self.connect():
            return None
        try:
            count = int(self._client.incr(key))
            if count == 1:
                self._client.expire(key, max(1, ttl_seconds))
            return count
        except (TypeError, ValueError, ValkeyError) as exc:
            logger.warning("Valkey counter failed for key=%s: %s", key, exc)
            return None


valkey_service = ValkeyService()

# Compatibility aliases for older imports. Remove only in a breaking release.
RedisService = ValkeyService
redis_service = valkey_service
