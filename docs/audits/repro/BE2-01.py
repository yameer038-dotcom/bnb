"""BE2-01: two guests buy tickets for the same event date; the organizer can accept only the first."""
from _env import make_client, ROOT  # noqa
import sys; sys.path.insert(0, str(ROOT / "backend"))
from datetime import date, timedelta
from tests.helpers import account
from tests.test_more_services import listing, host_id
from tests.test_events import EVENT, next_friday

with make_client() as client:
    account(client, "organizer@example.com")
    event_id = listing("events", EVENT, city="hama", price=10, owner=host_id(client))
    friday = str(next_friday())
    refs = []
    for i in range(2):
        account(client, f"guest{i}@example.com", role="guest")
        r = client.post("/api/events/bookings", json={"event_id": event_id, "date": friday, "tickets": {"standard": 1}, "pay_method": "card"})
        refs.append(r.json()["reference"])
    client.cookies.clear(); client.post("/api/auth/login", json={"email": "organizer@example.com", "password": "long enough"})
    codes = [client.post(f"/api/services/requests/{ref}/accept") for ref in refs]
    print([(c.status_code, c.json().get("detail") or c.json()["status"]) for c in codes])
    assert all(c.status_code == 200 for c in codes), "second buyer cannot be accepted (capacity is 5, only 2 seats used)"
    print("PASS")
