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
_SWEEP_EVERY = 60  # seconds: looking through all of them keeps every other request waiting
_swept_at = float("-inf")


def reset() -> None:
    """Forget everything (tests call this between runs)."""
    global _swept_at
    with _lock:
        _hits.clear()
        _swept_at = float("-inf")


def _sweep(now: float) -> None:
    """Forget the quiet ones when there are very many. Called with the lock held, after a hit was recorded."""
    global _swept_at
    if len(_hits) > _SWEEP_ABOVE and now - _swept_at >= _SWEEP_EVERY:
        _swept_at = now
        for stale in [k for k, w in _hits.items() if not w or w[-1] <= now - _LONGEST_WINDOW]:
            del _hits[stale]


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
        _sweep(now)
        return True


def require(name: str, user=None, per_user: int = 0, per_ip: int = 0, seconds: int = 3600, error: str = "too_many_requests") -> None:
    """429 when the signed-in user or the address has done `name` too often in the window. Both windows are looked at first
    and a hit is recorded only when both allow it: a refused request must not use up the address's allowance (BE3-11)."""
    keys = []
    if per_ip:
        keys.append(((f"{name}:ip", current_ip.get()), per_ip))
    if user is not None and per_user:
        keys.append(((f"{name}:user", user.id), per_user))
    now = time.monotonic()
    with _lock:
        windows = []
        for key, limit in keys:
            window = _hits[key]
            while window and window[0] <= now - seconds:
                window.popleft()
            windows.append((window, limit))
        if any(len(window) >= limit for window, limit in windows):
            raise HTTPException(429, error)
        for window, _ in windows:
            window.append(now)
        _sweep(now)
