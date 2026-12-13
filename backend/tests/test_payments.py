from app.db import SessionLocal
from app.models import BookingRecord
from tests.helpers import account, admin, book, live_place, sign_in, wallet_book


def setup(client):
    account(client, "host@example.com")
    place_id = live_place(client)
    account(client, "guest@example.com", role="guest")
    return place_id, wallet_book(client, place_id).json()["reference"]


def accept(client, reference):
    sign_in(client, "host@example.com")
    return client.post(f"/api/host/requests/{reference}/accept")


def pay(client, reference, status):
    sign_in(client, "admin@example.com")
    return client.post(f"/api/admin/bookings/{reference}/payment", json={"status": status})


def test_wallet_booking_needs_confirmed_payment_before_accept(client):
    _, reference = setup(client)
    admin(client)
    response = accept(client, reference)
    assert (response.status_code, response.json()["detail"]) == (400, "payment_not_confirmed")
    assert client.get("/api/host/requests").json()[0]["payment_status"] == "unpaid"

    assert pay(client, reference, "rejected").json()["payment_status"] == "rejected"
    assert accept(client, reference).json()["detail"] == "payment_not_confirmed"

    assert pay(client, reference, "confirmed").json()["payment_status"] == "confirmed"
    body = accept(client, reference).json()
    assert (body["status"], body["payment_status"]) == ("accepted", "confirmed")

    sign_in(client, "guest@example.com")
    assert client.get("/api/trips").json()[0]["payment_status"] == "confirmed"


def test_card_requests_stay_simulated(client):
    place_id, _ = setup(client)
    card = book(client, place_id, start_in_days=30).json()["reference"]
    assert client.get("/api/trips").json()[0]["payment_status"] == "card"
    admin(client)
    response = pay(client, card, "confirmed")
    assert (response.status_code, response.json()["detail"]) == (400, "not_wallet")
    assert accept(client, card).json()["status"] == "accepted"


def test_old_rows_without_payment_status_count_as_unpaid(client):
    _, reference = setup(client)
    with SessionLocal() as db:
        assert db.get(BookingRecord, reference).payment_status is None
    assert client.get("/api/trips").json()[0]["payment_status"] == "unpaid"


def test_only_admins_decide_payments_and_only_while_pending(client):
    _, reference = setup(client)
    assert client.post(f"/api/admin/bookings/{reference}/payment", json={"status": "confirmed"}).status_code == 403
    admin(client)
    assert pay(client, reference, "maybe").json()["detail"] == "bad_payment_status"
    assert pay(client, "DEMO-NOPE", "confirmed").status_code == 404
    pay(client, reference, "confirmed")
    accept(client, reference)
    response = pay(client, reference, "rejected")
    assert (response.status_code, response.json()["detail"]) == (409, "not_pending")
