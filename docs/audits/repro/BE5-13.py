"""BE5-13: the retry of a ticket order (MON-05: 'the same request twice gives back the first') fails with 'sold_out'
when the first order holds the last seats, because the seat check runs before the duplicate check."""
from _be5_env import make_client

from tests.helpers import account  # noqa: E402
from tests.test_events import EVENT, next_friday  # noqa: E402
from tests.test_more_services import host_id, listing  # noqa: E402

with make_client() as client:
    account(client, "organizer@example.com")
    event_id = listing("events", {**EVENT, "capacity": 3}, city="hama", price=10, owner=host_id(client))
    account(client, "guest@example.com", role="guest")
    order = {"event_id": event_id, "date": str(next_friday()), "tickets": {"standard": 3}, "pay_method": "card"}
    first = client.post("/api/events/bookings", json=order)
    retry = client.post("/api/events/bookings", json=order)  # the answer to the first was lost; the guest sends it again
    print("first:", first.status_code, "| retry:", retry.status_code, retry.json().get("detail") or retry.json()["reference"])
    assert retry.status_code == 201 and retry.json()["reference"] == first.json()["reference"]
    print("PASS")
