"""One confirmation books the stay and every ride; a "no" gets the next free one; hosts answer with a link."""

from datetime import timedelta

import pytest

from app.clock import syria_today
from app.db import SessionLocal
from app.features import notify, quick_answer
from app.features.medical_coordinator import MedicalBookingPart
from app.features.services.models import ServiceBooking
from app.models import BookingRecord, Place, User
from tests.helpers import account, admin, sign_in

PHONE = "+963944123456"


@pytest.fixture(autouse=True)
def homes(client):
    """The seed has one home per city: add the example homes, so there is a next one to offer."""
    from app.load_demo_places import add_demo_places

    with SessionLocal() as db:
        add_demo_places(db)


def trip(client, start_in=30):
    """A patient with a trip request that chose a stay and rides."""
    account(client, "patient@example.com", role="guest")
    clinic = client.get("/api/medical/clinics", params={"city": "damascus"}).json()[0]
    body = {"clinic_id": clinic["id"], "procedure": clinic["procedures"][0]["key"], "start": str(syria_today() + timedelta(days=start_in)),
            "guests": 1, "airport": "damascus", "phone": PHONE}
    made = client.post("/api/medical/trips", json=body)
    assert made.status_code == 201, made.text
    return made.json()["reference"]


def parts(client, reference):
    out = client.get(f"/api/medical/trips/{reference}/bookings")
    assert out.status_code == 200, out.text
    return out.json()


def agree(rows):
    return {r["part"]: r["offer"]["id"] for r in rows if r["offer"]}


def send(client, reference, rows, **more):
    return client.post(f"/api/medical/trips/{reference}/bookings", json={"pay_method": "card", "parts": agree(rows), **more})


def test_one_confirmation_books_the_stay_and_every_ride_once(client):
    reference = trip(client)
    before = parts(client, reference)
    kinds = [p["part"].split(":")[0] for p in before]
    assert kinds.count("stay") == 1 and kinds.count("arrival") == 1 and kinds.count("departure") == 1 and kinds.count("shuttle") >= 2
    assert all(p["status"] == "none" and p["offer"]["price"] > 0 and p["name"] for p in before)
    done = send(client, reference, before).json()
    assert done["failed"] == [] and {p["status"] for p in done["parts"]} == {"pending"}
    with SessionLocal() as db:
        assert db.query(BookingRecord).count() == 1 and db.query(ServiceBooking).count() == len(before) - 1
    again = send(client, reference, parts(client, reference)).json()  # nothing is open: nothing is sent twice
    assert again["failed"] == []
    with SessionLocal() as db:
        assert db.query(ServiceBooking).count() == len(before) - 1


def test_a_refusal_gets_the_next_free_one_and_only_what_was_seen_is_sent(client):
    reference = trip(client)
    first = parts(client, reference)
    send(client, reference, first)
    with SessionLocal() as db:
        booking = db.query(BookingRecord).one()
        refused = booking.place_id
        booking.status = "declined"
        db.commit()
    stay = next(p for p in parts(client, reference) if p["part"] == "stay")
    assert stay["status"] == "declined" and stay["offer"] and stay["offer"]["id"] != refused
    stale = client.post(f"/api/medical/trips/{reference}/bookings", json={"pay_method": "card", "parts": {"stay": refused}})
    assert stale.json()["detail"] == "offer_changed"
    out = send(client, reference, parts(client, reference)).json()
    assert next(p for p in out["parts"] if p["part"] == "stay")["status"] == "pending" and out["failed"] == []
    with SessionLocal() as db:
        assert db.query(MedicalBookingPart).filter_by(part="stay").count() == 2


def test_a_wallet_needs_its_number_and_one_number_pays_for_all(client):
    reference = trip(client)
    rows = parts(client, reference)
    none = client.post(f"/api/medical/trips/{reference}/bookings", json={"pay_method": "shamcash", "parts": agree(rows)}).json()
    assert none["failed"][0]["error"] == "need_transaction" and len(none["failed"]) == 1
    done = client.post(f"/api/medical/trips/{reference}/bookings", json={"pay_method": "shamcash", "transaction_number": "12345", "parts": agree(rows)}).json()
    assert done["failed"] == []


def test_only_the_patient_and_only_an_open_trip(client):
    reference = trip(client)
    rows = parts(client, reference)
    account(client, "other@example.com", role="guest")
    assert client.get(f"/api/medical/trips/{reference}/bookings").status_code == 404
    assert send(client, reference, rows).status_code == 404
    sign_in(client, "patient@example.com")
    assert client.post(f"/api/medical/trips/{reference}/cancel").status_code == 200
    assert send(client, reference, rows).json()["detail"] == "trip_closed"


def owned_stay(client):
    """A pending stay request on a home that has an owner."""
    account(client, "host@example.com")
    with SessionLocal() as db:
        host = db.query(User).filter(User.email == "host@example.com").one().id
    account(client, "guest@example.com", role="guest")
    start = syria_today() + timedelta(days=15)
    with SessionLocal() as db:
        place = db.query(Place).filter(Place.status == "live").first()
        place.owner_id = host
        db.commit()
        place_id = place.id
    made = client.post("/api/bookings", json={"place_id": place_id, "check_in": str(start), "check_out": str(start + timedelta(days=2)), "guests": 1, "pay_method": "card"})
    assert made.status_code == 201, made.text
    client.cookies.clear()
    return made.json()["reference"], host


def test_the_link_shows_no_guest_and_answers_without_signing_in(client):
    reference, host = owned_stay(client)
    token = quick_answer.token_for(reference, host)
    shown = client.post("/api/respond/info", json={"token": token}).json()
    assert shown["status"] == "pending" and shown["people"] == 1
    assert not {"guest_name", "for_name", "for_phone", "transaction_number", "note"} & set(shown)
    assert client.post("/api/respond/info", json={"token": token}).json()["status"] == "pending", "looking changes nothing"
    assert client.post("/api/respond/accept", json={"token": token}).json()["status"] == "accepted"
    assert client.post("/api/respond/decline", json={"token": token}).json()["detail"] == "not_pending"


@pytest.mark.parametrize("change", ["x", "other_owner", "old", "forged_reference"])
def test_a_wrong_link_is_refused(client, monkeypatch, change):
    reference, host = owned_stay(client)
    token = quick_answer.token_for(reference, host)
    if change == "x":
        token = token[:-2] + ("AA" if token[-2:] != "AA" else "BB")
    elif change == "other_owner":
        token = quick_answer.token_for(reference, host + 1)
    elif change == "old":
        monkeypatch.setattr(quick_answer.time, "time", lambda: 10**10)
    else:
        token = "DEMO-000000000000." + token.split(".", 1)[1]
    assert client.post("/api/respond/accept", json={"token": token}).json()["detail"] == "link_not_valid"


def test_the_live_sites_message_carries_the_link_and_staff_can_copy_it(client, monkeypatch):
    monkeypatch.setenv("PUBLIC_URL", "https://example.test/")
    notify.outbox.clear()
    reference, _ = owned_stay(client)
    assert any("https://example.test/#/respond?token=" + reference in m.text for m in notify.outbox), notify.outbox[-3:]
    assert client.get("/api/admin/respond-links").status_code == 401
    admin(client)
    row = next(r for r in client.get("/api/admin/respond-links").json() if r["reference"] == reference)
    assert row["link"].startswith("https://example.test/#/respond?token=")
