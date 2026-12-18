"""Token bucket rate limiter (one server). Use Redis when there are many servers."""

import math
import threading
import time
from collections import OrderedDict
from collections.abc import Callable

MAX_BUCKETS = 10_000
IDLE_SECONDS = 60.0


class RateLimiter:
    """Thread-safe, memory-bounded token bucket rate limiter keyed by client/user."""

    def __init__(self, per_minute: int, clock: Callable[[], float] = time.monotonic):
        if per_minute < 1:
            raise ValueError("per_minute must be at least 1")
        self.capacity = float(per_minute)
        self.refill_per_second = per_minute / 60
        self.clock = clock
        # Ordered by most recent activity so oldest active buckets can be evicted if full.
        self._buckets: OrderedDict[str, tuple[float, float]] = OrderedDict()
        self._lock = threading.Lock()

    def _evict_if_full(self, now: float) -> None:
        if len(self._buckets) < MAX_BUCKETS:
            return
        idle = [key for key, (_, seen) in self._buckets.items() if now - seen >= IDLE_SECONDS]
        for key in idle:
            del self._buckets[key]
        while len(self._buckets) >= MAX_BUCKETS:
            self._buckets.popitem(last=False)

    def check(self, key: str) -> int:
        """0 means allowed. Otherwise, the number of seconds to wait."""
        with self._lock:
            now = self.clock()
            existing = self._buckets.get(key)
            if existing is None:
                self._evict_if_full(now)
                tokens, last = self.capacity, now
            else:
                tokens, last = existing
                elapsed = max(0.0, now - last)
                tokens = min(self.capacity, tokens + elapsed * self.refill_per_second)
            if tokens >= 1:
                self._buckets[key] = (tokens - 1, now)
                self._buckets.move_to_end(key)
                return 0
            self._buckets[key] = (tokens, now)
            self._buckets.move_to_end(key)
            return max(1, math.ceil((1 - tokens) / self.refill_per_second))
