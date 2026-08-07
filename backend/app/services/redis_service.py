"""Shared cache backed by a Redis server."""

from __future__ import annotations

import json
import os
import random
import threading
import time
from typing import Any

from app.core.logger import get_logger

logger = get_logger(__name__)

try:
    import redis
    from redis.backoff import NoBackoff
    from redis.cluster import RedisCluster
    from redis.exceptions import RedisClusterException, RedisError
    from redis.retry import Retry
except ImportError:  # pragma: no cover - depends on the runtime package
    redis = None
    NoBackoff = None
    RedisCluster = None
    RedisClusterException = Exception
    RedisError = Exception
    Retry = None


def _env_bool(name: str, default: bool) -> bool:
    value = os.getenv(name)
    if value is None:
        return default
    normalized = value.strip().lower()
    if not normalized:
        return default
    if normalized in {"1", "true", "yes", "on"}:
        return True
    if normalized in {"0", "false", "no", "off"}:
        return False
    raise ValueError(
        f"{name} must be one of: true, false, 1, 0, yes, no, on, off"
    )


def _env_int(name: str, default: int) -> int:
    value = os.getenv(name)
    if not value:
        return default
    try:
        return int(value)
    except ValueError:
        logger.warning("Invalid integer for %s=%r; using %d", name, value, default)
        return default


def _env_float(name: str, default: float) -> float:
    value = os.getenv(name)
    if not value:
        return default
    try:
        parsed = float(value)
        if parsed <= 0:
            raise ValueError
        return parsed
    except ValueError:
        logger.warning("Invalid number for %s=%r; using %s", name, value, default)
        return default


def _validate_endpoint(host: str, port: int, database: int) -> str:
    endpoint = host.strip().strip("[]")
    if (
        not endpoint
        or "://" in endpoint
        or any(char.isspace() for char in endpoint)
        or any(char in endpoint for char in "/@?#\\")
    ):
        raise ValueError("REDIS_HOST must contain only an IP address or hostname")
    if not 1 <= port <= 65535:
        raise ValueError("REDIS_PORT must be between 1 and 65535")
    if database < 0:
        raise ValueError("REDIS_DB must be zero or a positive integer")
    return endpoint


class RedisService:
    """Redis cache facade that degrades cleanly unless marked as required."""

    def __init__(self) -> None:
        host = os.getenv("REDIS_HOST", "").strip()
        self.configuration_error: str | None = None
        self.tls_enabled = _env_bool("REDIS_TLS_ENABLED", False)
        try:
            try:
                port = int(os.getenv("REDIS_PORT", "6379"))
            except ValueError as exc:
                raise ValueError("REDIS_PORT must be an integer") from exc
            try:
                database = int(os.getenv("REDIS_DB", "0"))
            except ValueError as exc:
                raise ValueError("REDIS_DB must be an integer") from exc
            self.host = _validate_endpoint(host, port, database) if host else ""
            self.port = port
            self.database = database
        except ValueError as exc:
            self.host = ""
            self.port = 6379
            self.database = 0
            self.configuration_error = str(exc)

        self.namespace = os.getenv("REDIS_NAMESPACE", "mentrex").strip() or "mentrex"
        self.enabled = _env_bool("REDIS_ENABLED", bool(self.host))
        self.required = _env_bool("REDIS_REQUIRED", False)
        self.default_ttl_seconds = _env_int("REDIS_DEFAULT_TTL_SECONDS", 3600)
        self.cluster_mode = _env_bool("REDIS_CLUSTER_MODE", False)
        self.username = os.getenv("REDIS_USERNAME", "").strip()
        self.password = os.getenv("REDIS_PASSWORD", "")
        self.ca_cert_path = os.getenv("REDIS_CA_CERT_PATH", "").strip()
        self.socket_connect_timeout = _env_float(
            "REDIS_CONNECT_TIMEOUT_SECONDS",
            5.0,
        )
        self.socket_timeout = _env_float(
            "REDIS_SOCKET_TIMEOUT_SECONDS",
            10.0,
        )
        self.max_connections = _env_int("REDIS_MAX_CONNECTIONS", 50)
        self._client: Any | None = None
        self._connect_lock = threading.Lock()
        self._next_retry_at = 0.0
        self._retry_failures = 0

    @property
    def available(self) -> bool:
        return self._client is not None

    def connect(self) -> bool:
        if not self.enabled:
            return False
        if self._client is not None:
            return True
        if not self._connect_lock.acquire(blocking=False):
            return False
        try:
            if self._client is not None:
                return True
            now = time.monotonic()
            if now < self._next_retry_at:
                return False

            if (
                redis is None
                or Retry is None
                or NoBackoff is None
                or (self.cluster_mode and RedisCluster is None)
            ):
                logger.warning("The Redis client is not installed; caching disabled")
                return False
            if self.configuration_error:
                logger.warning(
                    "Cache configuration is invalid: %s",
                    self.configuration_error,
                )
                return False
            if not self.host:
                logger.info("No Redis endpoint is configured; caching disabled")
                return False
            if self.ca_cert_path and not self.tls_enabled:
                logger.warning(
                    "REDIS_CA_CERT_PATH requires REDIS_TLS_ENABLED=true"
                )
                return False
            if self.cluster_mode and self.database != 0:
                logger.warning("REDIS_DB must be 0 when REDIS_CLUSTER_MODE=true")
                return False

            client = None
            try:
                client_options: dict[str, Any] = {
                    "host": self.host,
                    "port": self.port,
                    "decode_responses": True,
                    "socket_connect_timeout": self.socket_connect_timeout,
                    "socket_timeout": self.socket_timeout,
                    "socket_keepalive": True,
                    "ssl": self.tls_enabled,
                    # Redis is a cache, so a failed command is never replayed.
                    # In particular, retrying INCR could over-count a request
                    # and leave a rate-limit key without its first-write TTL.
                    "retry": Retry(NoBackoff(), 0),
                }
                if self.cluster_mode:
                    client_options["cluster_error_retry_attempts"] = 0
                else:
                    client_options["db"] = self.database
                    client_options["health_check_interval"] = 30
                if self.max_connections > 0:
                    client_options["max_connections"] = self.max_connections
                if self.username:
                    client_options["username"] = self.username
                if self.password:
                    client_options["password"] = self.password
                if self.ca_cert_path:
                    client_options["ssl_ca_certs"] = self.ca_cert_path

                client_type = RedisCluster if self.cluster_mode else redis.Redis
                client = client_type(**client_options)
                client.ping()
            except (
                OSError,
                RuntimeError,
                TypeError,
                RedisError,
                RedisClusterException,
                ValueError,
            ) as exc:
                if client is not None:
                    try:
                        client.close()
                    except Exception:
                        pass
                self._schedule_retry(now)
                logger.warning(
                    "Redis is unavailable; continuing without cache - error_type=%s",
                    type(exc).__name__,
                )
                return False

            self._client = client
            self._retry_failures = 0
            self._next_retry_at = 0.0
            logger.info(
                "Cache connected - backend=redis, namespace=%s, cluster_mode=%s",
                self.namespace,
                self.cluster_mode,
            )
            return True
        finally:
            self._connect_lock.release()

    def _schedule_retry(self, now: float | None = None) -> None:
        """Schedule a jittered reconnect without replaying cache commands."""
        self._retry_failures += 1
        cap = min(30.0, 0.5 * (2 ** min(self._retry_failures, 6)))
        delay = random.uniform(cap / 2, cap)
        self._next_retry_at = (time.monotonic() if now is None else now) + delay

    def _get_client(self) -> Any | None:
        if not self.connect():
            return None
        return self._client

    def _mark_unavailable(
        self,
        operation: str,
        exc: Exception,
        failed_client: Any,
    ) -> None:
        if self._client is failed_client:
            with self._connect_lock:
                if self._client is failed_client:
                    self._client = None
                    self._schedule_retry()
        try:
            failed_client.close()
        except Exception:
            pass
        logger.warning(
            "Redis %s failed; bypassing cache temporarily - error_type=%s",
            operation,
            type(exc).__name__,
        )

    def check_health(self) -> bool:
        if not self.enabled:
            return not self.required
        client = self._get_client()
        if client is None:
            return False
        try:
            client.ping()
            return True
        except (RedisError, RedisClusterException, OSError) as exc:
            self._mark_unavailable("health check", exc, client)
            return False

    def close(self) -> None:
        with self._connect_lock:
            client = self._client
            self._client = None
        if client is None:
            return
        try:
            client.close()
        except (RedisError, RedisClusterException, OSError) as exc:
            logger.warning("Redis close failed: %s", exc)

    def key(self, *parts: str) -> str:
        safe_parts = [str(part).replace(" ", "_") for part in parts if part]
        return ":".join([self.namespace, *safe_parts])

    def get_json(self, key: str) -> Any | None:
        client = self._get_client()
        if client is None:
            return None
        try:
            raw = client.get(key)
            return json.loads(raw) if raw else None
        except json.JSONDecodeError as exc:
            logger.warning("Redis get failed for key=%s: %s", key, exc)
            return None
        except (RedisError, RedisClusterException) as exc:
            self._mark_unavailable("get", exc, client)
            return None

    def set_json(
        self,
        key: str,
        value: Any,
        ttl_seconds: int | None = None,
    ) -> None:
        client = self._get_client()
        if client is None:
            return
        ttl = ttl_seconds if ttl_seconds is not None else self.default_ttl_seconds
        try:
            payload = json.dumps(value, separators=(",", ":"), sort_keys=True)
            client.set(key, payload, ex=ttl if ttl > 0 else None)
        except TypeError as exc:
            logger.warning("Redis set failed for key=%s: %s", key, exc)
        except (RedisError, RedisClusterException) as exc:
            self._mark_unavailable("set", exc, client)

    def delete(self, *keys: str) -> None:
        if not keys:
            return
        client = self._get_client()
        if client is None:
            return
        try:
            for key in keys:
                client.delete(key)
        except (RedisError, RedisClusterException) as exc:
            self._mark_unavailable("delete", exc, client)

    def delete_required(self, *keys: str) -> None:
        """Delete keys or raise when an enabled cache cannot be reached."""
        if not keys or not self.enabled:
            return
        client = self._get_client()
        if client is None:
            raise RuntimeError("Redis cleanup is unavailable")
        try:
            for key in keys:
                client.delete(key)
        except (RedisError, RedisClusterException) as exc:
            self._mark_unavailable("required delete", exc, client)
            raise RuntimeError("Redis cleanup failed") from exc

    def delete_pattern(self, pattern: str) -> None:
        client = self._get_client()
        if client is None:
            return
        try:
            for key in client.scan_iter(match=pattern, count=100):
                client.delete(key)
        except (RedisError, RedisClusterException) as exc:
            self._mark_unavailable("pattern delete", exc, client)

    def delete_pattern_required(self, pattern: str) -> None:
        """Delete a key pattern or raise when an enabled cache is unavailable."""
        if not self.enabled:
            return
        client = self._get_client()
        if client is None:
            raise RuntimeError("Redis cleanup is unavailable")
        try:
            for key in client.scan_iter(match=pattern, count=100):
                client.delete(key)
        except (RedisError, RedisClusterException) as exc:
            self._mark_unavailable("required pattern delete", exc, client)
            raise RuntimeError("Redis cleanup failed") from exc

    def increment_with_ttl(self, key: str, ttl_seconds: int) -> int | None:
        """Increment a shared counter and set its first-write expiry."""
        client = self._get_client()
        if client is None:
            return None
        try:
            count = int(client.incr(key))
            if count == 1:
                client.expire(key, max(1, ttl_seconds))
            return count
        except (TypeError, ValueError) as exc:
            logger.warning("Redis counter failed for key=%s: %s", key, exc)
            return None
        except (RedisError, RedisClusterException) as exc:
            self._mark_unavailable("counter", exc, client)
            return None


redis_service = RedisService()
