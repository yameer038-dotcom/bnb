"""BE5-06: a FREE event (total 0) paid with a wallet still needs a transfer number, and the organizer cannot
accept it until an admin 'confirms' a payment of 0. (The order form's default method is the wallet.)"""
from _be5_env import make_client

from tests.helpers import account, sign_in  # noqa: E402
from tests.test_events import EVENT, next_friday  # noqa: E402
from tests.test_more_services import host_id, listing  # noqa: E402

with make_client() as client:
    account(client, "organizer@example.com")
    free = listing("events", {**EVENT, "tickets": {"standard": 0}}, city="hama", price=0, owner=host_id(client))
    account(client, "guest@example.com", role="guest")
    order = {"event_id": free, "date": str(next_friday()), "tickets": {"standard": 2}, "pay_method": "shamcash"}
    no_number = client.post("/api/events/bookings", json=order)
    print("free event, wallet, no transfer number:", no_number.status_code, no_number.json().get("detail") or {"total": no_number.json()["total"]})
    with_number = client.post("/api/events/bookings", json={**order, "transaction_number": "12345"})
    print("free event, wallet, made-up number 12345:", with_number.status_code, "total", with_number.json()["total"], "pay_now", with_number.json()["pay_now"])
    reference = with_number.json()["reference"]
    sign_in(client, "organizer@example.com")
    accept = client.post(f"/api/services/requests/{reference}/accept")
    print("organizer accepts:", accept.status_code, accept.json().get("detail") or accept.json()["status"])
    assert no_number.status_code == 201, "a $0 order should not need a payment reference"
    assert accept.status_code == 200, "a $0 order should not wait for an admin to check a payment"
    print("PASS")
