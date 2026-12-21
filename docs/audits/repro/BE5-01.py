"""BE5-01: simultaneous ticket orders sell more seats than the event has (no lock between the seat check and the insert).

Eight guests order the last (only) seat of an event at the same moment. Fixed code lets one order in.
Because it is a race, the script tries up to 5 rounds and fails if any round sells more than the capacity.
"""
import threading

from _be5_env import make_client

from datetime import timedelta  # noqa: E402

from fastapi.testclient import TestClient  # noqa: E402

from app.db import SessionLocal  # noqa: E402
from app.features.services.models import ServiceBooking  # noqa: E402
from app.main import app  # noqa: E402
from tests.helpers import account  # noqa: E402
from tests.test_events import EVENT, next_friday  # noqa: E402
from tests.test_more_services import host_id, listing  # noqa: E402

GUESTS, CAPACITY, ROUNDS = 8, 1, 5

with make_client() as client:
    account(client, "organizer@example.com")
    organizer = host_id(client)
    jars = []
    for i in range(GUESTS):
        account(client, f"guest{i}@example.com", role="guest")
        jars.append(dict(client.cookies))
    worst = 0
    for round_no in range(ROUNDS):
        event_id = listing("events", {**EVENT, "capacity": CAPACITY}, city="hama", price=10, owner=organizer)
        day = str(next_friday())
        barrier = threading.Barrier(GUESTS)
        codes = []

        def order(jar):
            browser = TestClient(app, cookies=jar)
            barrier.wait()
            body = {"event_id": event_id, "date": day, "tickets": {"standard": 1}, "pay_method": "card"}
            codes.append(browser.post("/api/events/bookings", json=body).status_code)

        threads = [threading.Thread(target=order, args=(jar,)) for jar in jars]
        [t.start() for t in threads]
        [t.join() for t in threads]
        with SessionLocal() as db:
            held = db.query(ServiceBooking).filter(ServiceBooking.listing_id == event_id).count()
        print(f"round {round_no + 1}: capacity {CAPACITY}, orders saved {held}, answers {sorted(codes)}")
        worst = max(worst, held)
    assert worst <= CAPACITY, f"oversold: {worst} orders for {CAPACITY} seat(s)"
    print("PASS")
