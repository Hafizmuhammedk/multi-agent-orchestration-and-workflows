"""Small in-process rate limiter for expensive public API operations."""

from __future__ import annotations

import os
import hashlib
import threading
import time
from collections import defaultdict, deque

from app.services.valkey_service import valkey_service


def _positive_int(name: str, default: int) -> int:
    try:
        return max(1, int(os.getenv(name, str(default))))
    except ValueError:
        return default


class RateLimitService:
    """Bound costly requests even when the optional shared cache is unavailable."""

    def __init__(self) -> None:
        self.requests_per_minute = _positive_int("RATE_LIMIT_PER_MINUTE", 60)
        self._events: dict[str, deque[float]] = defaultdict(deque)
        self._lock = threading.Lock()

    def allow(self, identity: str) -> bool:
        now = time.monotonic()
        wall_minute = int(time.time() // 60)
        identity_scope = hashlib.sha256(identity.encode("utf-8")).hexdigest()[:20]
        shared_count = valkey_service.increment_with_ttl(
            valkey_service.key("rate_limit", identity_scope, str(wall_minute)),
            65,
        )
        if shared_count is not None:
            return shared_count <= self.requests_per_minute

        cutoff = now - 60
        with self._lock:
            events = self._events[identity]
            while events and events[0] <= cutoff:
                events.popleft()
            if len(events) >= self.requests_per_minute:
                return False
            events.append(now)
            if len(self._events) > 10_000:
                self._prune(cutoff)
            return True

    def _prune(self, cutoff: float) -> None:
        stale = [key for key, events in self._events.items() if not events or events[-1] <= cutoff]
        for key in stale:
            self._events.pop(key, None)


rate_limit_service = RateLimitService()
