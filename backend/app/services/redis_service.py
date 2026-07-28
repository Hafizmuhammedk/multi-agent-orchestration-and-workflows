"""Optional Redis integration for backend caching and durable shared memory."""

from __future__ import annotations

import json
import os
import time
from typing import Any

from app.core.logger import get_logger

logger = get_logger(__name__)

try:
    import redis
    from redis.exceptions import RedisError
except ImportError:  # pragma: no cover - depends on optional runtime package
    redis = None
    RedisError = Exception


def _env_bool(name: str, default: bool) -> bool:
    value = os.getenv(name)
    if value is None:
        return default
    return value.strip().lower() not in {"0", "false", "no", "off"}


def _env_int(name: str, default: int) -> int:
    value = os.getenv(name)
    if not value:
        return default
    try:
        return int(value)
    except ValueError:
        logger.warning("Invalid integer for %s=%r; using %d", name, value, default)
        return default


class RedisService:
    """Small Redis facade that degrades cleanly when Redis is unavailable."""

    def __init__(self) -> None:
        self.url = os.getenv("REDIS_URL", "").strip()
        self.namespace = os.getenv("REDIS_NAMESPACE", "mentrex").strip() or "mentrex"
        self.enabled = _env_bool("REDIS_ENABLED", bool(self.url))
        self.default_ttl_seconds = _env_int("REDIS_DEFAULT_TTL_SECONDS", 3600)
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

        if redis is None:
            logger.warning("Redis package is not installed; Redis caching disabled")
            return False
        if not self.url:
            logger.info("REDIS_URL is not configured; Redis caching disabled")
            return False

        try:
            client = redis.Redis.from_url(
                self.url,
                decode_responses=True,
                socket_connect_timeout=1,
                socket_timeout=1,
                health_check_interval=30,
            )
            client.ping()
        except RedisError as exc:
            self._next_retry_at = now + 30
            logger.warning("Redis is unavailable; continuing without cache: %s", exc)
            return False

        self._client = client
        logger.info("Redis connected - namespace=%s", self.namespace)
        return True

    def close(self) -> None:
        if self._client is None:
            return
        try:
            self._client.close()
        except RedisError as exc:
            logger.warning("Redis close failed: %s", exc)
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
        except (RedisError, json.JSONDecodeError) as exc:
            logger.warning("Redis get failed for key=%s: %s", key, exc)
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
        except (TypeError, RedisError) as exc:
            logger.warning("Redis set failed for key=%s: %s", key, exc)

    def delete(self, *keys: str) -> None:
        if not keys or not self.connect():
            return
        try:
            self._client.delete(*keys)
        except RedisError as exc:
            logger.warning("Redis delete failed: %s", exc)

    def delete_pattern(self, pattern: str) -> None:
        if not self.connect():
            return
        try:
            keys = list(self._client.scan_iter(match=pattern, count=100))
            if keys:
                self._client.delete(*keys)
        except RedisError as exc:
            logger.warning("Redis delete pattern failed for pattern=%s: %s", pattern, exc)


redis_service = RedisService()
