"""Limits on how often one person (or one address) may do something (SEC-01, SEC-05, SEC-06).

Hits are counted in memory, per server process, in a sliding window. That stops a script on one
machine and one visitor draining the AI allowance, and it costs no database writes. It is not shared
between several server processes and it starts again after a restart: when the app runs on more than
one process, move the counters to a shared store (decision D5 in docs/audits/known-issues.md).

The caller's address is read once per request by a middleware (main.py) and kept in `current_ip`, so
any code can limit by address without having the request object.
"""
import threading
import time
from collections import defaultdict, deque
from contextvars import ContextVar

from fastapi import HTTPException

current_ip: ContextVar[str] = ContextVar("current_ip", default="unknown")

_hits: dict[tuple, deque] = defaultdict(deque)
_lock = threading.Lock()
_SWEEP_ABOVE = 20000  # keys; then forget the ones that have gone quiet
_LONGEST_WINDOW = 86400


def reset() -> None:
    """Forget everything (tests call this between runs)."""
    with _lock:
        _hits.clear()


def allow(name: str, key, limit: int, seconds: int = 3600) -> bool:
    """Count one hit for `key`; False when it already had `limit` hits in the last `seconds`."""
    now = time.monotonic()
    with _lock:
        window = _hits[(name, key)]
        while window and window[0] <= now - seconds:
            window.popleft()
        if len(window) >= limit:
            return False
        window.append(now)
        if len(_hits) > _SWEEP_ABOVE:
            for stale in [k for k, w in _hits.items() if not w or w[-1] <= now - _LONGEST_WINDOW]:
                del _hits[stale]
        return True


def require(name: str, user=None, per_user: int = 0, per_ip: int = 0, seconds: int = 3600, error: str = "too_many_requests") -> None:
    """429 when the signed-in user or the address has done `name` too often in the window."""
    ip_ok = not per_ip or allow(f"{name}:ip", current_ip.get(), per_ip, seconds)
    user_ok = user is None or not per_user or allow(f"{name}:user", user.id, per_user, seconds)
    if not (ip_ok and user_ok):
        raise HTTPException(429, error)
