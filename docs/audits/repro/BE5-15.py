"""BE5-15: providers can publish listings that can never be booked: a driver with no prices at all, an event with no
upcoming date (its last day is before its first day). They go live, and the driver shows in the public list with no route."""
from _be5_env import make_client

from datetime import timedelta  # noqa: E402

from app.clock import syria_today  # noqa: E402
from tests.helpers import account  # noqa: E402
from tests.test_events import EVENT  # noqa: E402

with make_client() as client:
    account(client, "host@example.com")
    driver = client.post("/api/provider/transport", json={"vehicle": "sedan", "make_model": "Kia Rio", "seats": 4, "city": "hama"}).json()
    published = client.post(f"/api/provider/transport/{driver['id']}/publish")
    print("driver with no prices: created, publish ->", published.status_code, published.json().get("status") or published.json().get("detail"))

    today = syria_today()
    body = {**EVENT, "city": "hama", "first_day": str(today + timedelta(days=30)), "last_day": str(today + timedelta(days=10))}
    event = client.post("/api/provider/events", json=body)
    print("event ending before it starts: create ->", event.status_code)
    event_published = client.post(f"/api/provider/events/{event.json()['id']}/publish") if event.status_code == 201 else None
    print("  publish ->", event_published.status_code if event_published else None)
    assert published.status_code == 400, "a driver without any price should not go live"
    assert event.status_code == 422 or (event_published is not None and event_published.status_code == 400)
    print("PASS")
