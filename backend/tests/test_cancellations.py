from datetime import date, timedelta

from app.clock import syria_today
from app.booking_rules import guest_fee_refundable
from tests.helpers import account, book, live_place, sign_in


def setup(client, start_in_days=20):
    account(client, "host@example.com")
    place_id = live_place(client)
    account(client, "guest@example.com", role="guest")
    return place_id, book(client, place_id, start_in_days=start_in_days).json()["reference"]


def accept(client, reference):
    sign_in(client, "host@example.com")
    assert client.post(f"/api/host/requests/{reference}/accept").json()["status"] == "accepted"


def test_refund_rule():
    today = date(2026, 1, 1)
    # moderate (the default): the fee comes back up to 5 days before
    assert guest_fee_refundable(today + timedelta(days=5), today)
    assert not guest_fee_refundable(today + timedelta(days=4), today)
    # flexible: up to 1 day before; firm: up to 14 days before
    assert guest_fee_refundable(today + timedelta(days=1), today, "flexible")
    assert not guest_fee_refundable(today, today, "flexible")
    assert guest_fee_refundable(today + timedelta(days=14), today, "firm")
    assert not guest_fee_refundable(today + timedelta(days=13), today, "firm")
    assert not guest_fee_refundable(today, today)


def test_the_server_applies_the_homes_rule_and_tells_the_screens(client):  # MON-01
    account(client, "host@example.com")
    place_id = live_place(client)
    assert client.patch(f"/api/host/places/{place_id}", json={"cancel_rule": "flexible"}).status_code == 200
    account(client, "early@example.com", role="guest")
    flexible = book(client, place_id, start_in_days=2, nights=1).json()["reference"]  # free until 1 day before
    assert client.get("/api/trips").json()[0]["refundable_now"] is True

    sign_in(client, "host@example.com")
    assert client.patch(f"/api/host/places/{place_id}", json={"cancel_rule": "firm"}).status_code == 200
    account(client, "late@example.com", role="guest")
    firm = book(client, place_id, start_in_days=10, nights=1).json()["reference"]  # firm needs 14 days
    assert client.get("/api/trips").json()[0]["refundable_now"] is False
    assert client.post(f"/api/trips/{firm}/cancel").json()["fee_refundable"] is False

    # what the first guest was promised stays, although the home is firm now
    sign_in(client, "early@example.com")
    assert client.get("/api/trips").json()[0]["refundable_now"] is True
    assert client.post(f"/api/trips/{flexible}/cancel").json()["fee_refundable"] is True


def test_guest_cancels_early_and_the_fee_is_refundable(client):
    _, reference = setup(client, start_in_days=20)
    body = client.post(f"/api/trips/{reference}/cancel").json()
    assert (body["status"], body["cancelled_by"], body["fee_refundable"]) == ("cancelled", "guest", True)
    again = client.post(f"/api/trips/{reference}/cancel")
    assert (again.status_code, again.json()["detail"]) == (409, "cannot_cancel")


def test_guest_cancels_late_and_the_fee_is_not_refundable(client):
    _, reference = setup(client, start_in_days=4)
    accept(client, reference)
    sign_in(client, "guest@example.com")
    body = client.post(f"/api/trips/{reference}/cancel").json()
    assert (body["status"], body["fee_refundable"]) == ("cancelled", False)


def test_only_the_guest_cancels_their_trip(client):
    _, reference = setup(client)
    account(client, "other@example.com", role="guest")
    response = client.post(f"/api/trips/{reference}/cancel")
    assert (response.status_code, response.json()["detail"]) == (403, "not_yours")
    assert client.post("/api/trips/DEMO-NOPE/cancel").status_code == 404


def test_host_cancels_accepted_bookings_only_and_fee_is_refundable(client):
    _, reference = setup(client, start_in_days=3)
    sign_in(client, "host@example.com")
    response = client.post(f"/api/host/requests/{reference}/cancel")
    assert (response.status_code, response.json()["detail"]) == (409, "cannot_cancel")
    accept(client, reference)
    body = client.post(f"/api/host/requests/{reference}/cancel").json()
    assert (body["status"], body["cancelled_by"], body["fee_refundable"]) == ("cancelled", "host", True)

    account(client, "other@example.com")
    assert client.post(f"/api/host/requests/{reference}/cancel").json()["detail"] == "not_yours"


def test_cancelled_bookings_free_the_dates(client):
    place_id, reference = setup(client)
    accept(client, reference)
    start = syria_today() + timedelta(days=20)
    stay = {"place_id": place_id, "check_in": str(start), "check_out": str(start + timedelta(days=2)), "guests": 2}
    assert client.post("/api/quotes", json=stay).json()["detail"] == "dates_taken"

    sign_in(client, "guest@example.com")
    client.post(f"/api/trips/{reference}/cancel")
    assert client.post("/api/quotes", json=stay).status_code == 200
    assert book(client, place_id, start_in_days=20).status_code == 201
