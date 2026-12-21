"""BE3 booking race: MON-05 ("the same request sent twice gives back the first one") is a check-then-insert with
no lock and no unique constraint. Two identical requests that are in flight at the same moment (a double tap, a
retry that overtakes the slow first answer) both find "no pending request like this" and both insert one.
Part 1 sends 30 pairs at the same moment with no tricks; part 2 forces the overlap with a barrier so it always shows.
Run: python docs/audits/repro/BE3-03.py   (fails today; passes once duplicates cannot happen)."""
import threading
from datetime import timedelta

import _be3_env as env

client = env.make_client()
from helpers import account  # noqa: E402
from sqlalchemy import func, select  # noqa: E402

from app import main, ratelimit  # noqa: E402
from app.clock import syria_today  # noqa: E402
from app.db import SessionLocal  # noqa: E402
from app.models import BookingRecord  # noqa: E402

account(client, "guest@example.com", role="guest")
start = syria_today() + timedelta(days=10)


def body(offset):
    first = start + timedelta(days=offset)
    return {"place_id": "courtyard-house", "check_in": str(first), "check_out": str(first + timedelta(days=2)),
            "guests": 2, "pay_method": "card"}


def pending_count():
    with SessionLocal() as db:
        return db.scalar(select(func.count()).select_from(BookingRecord))


def fire_two(payload, gate=None):
    """Two identical requests at the same moment."""
    results = []

    def send():
        if gate:
            gate.wait()
        results.append(client.post("/api/bookings", json=payload))

    threads = [threading.Thread(target=send) for _ in range(2)]
    for t in threads:
        t.start()
    for t in threads:
        t.join()
    return results


# Part 1: natural timing, 30 different date pairs
duplicates = 0
for offset in range(30):
    ratelimit.reset()  # the booking limit (20 an hour) would stop the loop
    gate = threading.Barrier(2)
    before = pending_count()
    fire_two(body(offset * 3), gate)
    duplicates += (pending_count() - before) == 2
print(f"part 1: {duplicates} of 30 simultaneous pairs created TWO pending requests for one trip")

# Part 2: force the overlap (both requests are inside the gap between the "already sent?" check and the insert)
real = main.refuse_used_number
gap = threading.Barrier(2, timeout=10)


def slow_gap(*args, **kwargs):
    try:
        gap.wait()
    except threading.BrokenBarrierError:
        pass
    return real(*args, **kwargs)


main.refuse_used_number = slow_gap
ratelimit.reset()
before = pending_count()
results = fire_two(body(200))
main.refuse_used_number = real
made = pending_count() - before
print(f"part 2: {[r.status_code for r in results]} -> {made} pending requests saved for one trip (references {[r.json()['reference'] for r in results]})")
assert made == 1 and duplicates == 0, "BUG: the same request sent twice at once makes two bookings"
