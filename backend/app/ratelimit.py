"""A small in-memory rate limiter.

It slows down guessing at the admin password and stops one visitor from
holding every date with unpaid bookings. Counts live in this process, so they
reset on restart and are per process: enough for a single small API server.
"""

import threading
import time
from collections import defaultdict, deque

from fastapi import Request

from .config import get_settings
from .errors import ApiError

_lock = threading.Lock()
_hits: dict[tuple[str, str], deque[float]] = defaultdict(deque)
MAX_KEYS = 20_000


def client_ip(request: Request) -> str:
    if get_settings().trust_proxy_headers:
        forwarded = request.headers.get("x-forwarded-for")
        if forwarded:
            return forwarded.split(",")[0].strip()
    return request.client.host if request.client else "unknown"


def allow(bucket: str, key: str, limit: int, window_seconds: int) -> bool:
    """Records a hit and says whether it is within `limit` per window."""
    now = time.monotonic()
    with _lock:
        if len(_hits) > MAX_KEYS:
            for stale in [k for k, hits in _hits.items() if not hits or hits[-1] < now - 3600]:
                del _hits[stale]
        hits = _hits[(bucket, key)]
        while hits and hits[0] <= now - window_seconds:
            hits.popleft()
        if len(hits) >= limit:
            return False
        hits.append(now)
        return True


def enforce(bucket: str, key: str, limit: int, window_seconds: int) -> None:
    if not allow(bucket, key, limit, window_seconds):
        raise ApiError(
            429, "too_many_requests", "Too many attempts. Please wait a few minutes and try again."
        )


def reset() -> None:
    with _lock:
        _hits.clear()
