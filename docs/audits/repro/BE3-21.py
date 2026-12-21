"""BE3 /api/search "why nothing matched": the wish that is dropped is chosen BEFORE the dates are checked. If the place that
is left after dropping the wish is booked on those dates, the page gets `relaxed: ["amenities"]` ("nothing matched the pool,
here is what is left without it") and an empty list: it names a wish to drop and shows nothing, and a free place that
matches only after dropping a different wish is never offered.
Run: python docs/audits/repro/BE3-21.py   (fails today; passes when `relaxed` is only set for a list that is not empty)."""
from datetime import timedelta

import _be3_env as env

client = env.make_client()
from app.clock import syria_today  # noqa: E402
from app.db import SessionLocal  # noqa: E402
from app.models import BookingRecord  # noqa: E402

start = syria_today() + timedelta(days=10)
with SessionLocal() as db:  # the only farm in Hama is taken on those dates
    db.add(BookingRecord(reference="T-1", place_id="riverside-farmhouse", check_in=start, check_out=start + timedelta(days=3), guests=1,
                         pay_method="card", transaction_number="", total=1, pay_now=1, status="accepted"))
    db.commit()
dates = {"check_in": str(start), "check_out": str(start + timedelta(days=2))}
body = client.get("/api/search", params={"q": "farm pool hama", **dates}).json()
print("farm + pool + Hama on those dates: relaxed =", body["relaxed"], "| places =", [p["id"] for p in body["places"]])
assert not (body["relaxed"] and not body["places"]), "BUG: says what was dropped, then shows nothing"
