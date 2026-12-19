"""BE2-02: GET /api/events with a far-away end date loops day by day for every weekly event
(slow), and end=9999-12-31 crashes with OverflowError (500)."""
from _env import make_client, ROOT  # noqa
import time
from tests.test_more_services import listing
from tests.test_events import EVENT

with make_client(raise_errors=False) as client:
    listing("events", EVENT, city="hama", price=10)  # a weekly event (no last_day)
    t = time.time()
    r = client.get("/api/events", params={"start": "2026-01-01", "end": "5000-01-01"})
    took = time.time() - t
    print(f"end=5000-01-01: status {r.status_code}, {took:.1f} s for ONE request")
    r2 = client.get("/api/events", params={"start": "2026-01-01", "end": "9999-12-31"})
    print(f"end=9999-12-31: status {r2.status_code}")
    assert (r.status_code != 200 or took < 1.0) and r2.status_code < 500, "range not limited"
    print("PASS")
