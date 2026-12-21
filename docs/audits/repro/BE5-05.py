"""BE5-05: GET /api/events with only a start date returns nothing when the start is more than 120 days away
(the missing end defaults to today + 120, not to start + something)."""
from _be5_env import make_client

from datetime import timedelta  # noqa: E402

from app.clock import syria_today  # noqa: E402

with make_client() as client:
    today = syria_today()
    start = today + timedelta(days=200)
    only_start = client.get("/api/events", params={"start": str(start)}).json()
    with_end = client.get("/api/events", params={"start": str(start), "end": str(start + timedelta(days=30))}).json()
    print(f"start={start} only: {len(only_start)} event(s); the same start with end=start+30: {len(with_end)} event(s)")
    assert with_end, "setup: the example weekly events must show up for that month"
    assert only_start, "events 'from this date on' shows nothing, although the same date with an end shows events"
    print("PASS")
