from datetime import timedelta

from sqlalchemy import func, select

from app.clock import syria_today
from app.db import SessionLocal, init_db
from app.models import BookingRecord, Place
from tests.helpers import account


def stay(**overrides):
    start = syria_today() + timedelta(days=7)
    body = {
        "place_id": "courtyard-house",
        "check_in": str(start),
        "check_out": str(start + timedelta(days=3)),
        "guests": 2,
    }
    return body | overrides


def count(model):
    with SessionLocal() as db:
        return db.scalar(select(func.count()).select_from(model))


def test_search_in_both_languages(client):
    def ids(**params):
        return [p["id"] for p in client.get("/api/places", params=params).json()]

    assert ids(q="chalet in latakia") == ["mountain-chalet"]
    assert ids(q="مزرعه حماة") == ["riverside-farmhouse"]
    assert ids(q="farmhouse tartous") == ["farm-with-pool"]
    assert ids(q="zzz") == []
    assert len(ids()) == 8


def test_places_come_from_the_database(client):
    with SessionLocal() as db:
        db.get(Place, "courtyard-house").price = 99
        db.commit()

    assert client.get("/api/places/courtyard-house").json()["price"] == 99
    assert client.post("/api/quotes", json=stay()).json()["total"] == 297
    assert client.get("/api/places/nowhere").status_code == 404


def test_seeding_again_changes_nothing(client):
    with SessionLocal() as db:
        db.get(Place, "stone-house").price = 77
        db.commit()

    init_db()

    assert count(Place) == 8
    assert client.get("/api/places/stone-house").json()["price"] == 77


def test_quote(client):
    body = client.post("/api/quotes", json=stay()).json()
    assert (body["nights"], body["total"], body["pay_now"], body["pay_on_arrival"]) == (3, 135, 13.5, 121.5)
    assert count(BookingRecord) == 0


def test_valid_booking_is_saved_as_pending(client):
    account(client, "guest@example.com", role="guest")
    response = client.post("/api/bookings", json=stay(pay_method="shamcash", transaction_number=" 123 "))
    assert response.status_code == 201
    body = response.json()
    assert body["status"] == "pending"

    with SessionLocal() as db:
        saved = db.get(BookingRecord, body["reference"])
        assert (saved.place_id, saved.guests, saved.pay_method) == ("courtyard-house", 2, "shamcash")
        assert (saved.transaction_number, saved.total, saved.pay_now, saved.status) == ("123", 135, 13.5, "pending")


def test_card_booking_keeps_no_transaction_number(client):
    account(client, "guest@example.com", role="guest")
    body = client.post("/api/bookings", json=stay(pay_method="card", transaction_number="999")).json()

    with SessionLocal() as db:
        assert db.get(BookingRecord, body["reference"]).transaction_number == ""


def test_invalid_bookings_are_rejected_and_not_saved(client):
    account(client, "guest@example.com", role="guest")
    def error(**overrides):
        body = stay(pay_method="shamcash") | overrides
        return client.post("/api/bookings", json=body).json()["detail"]

    assert error() == "need_transaction"
    assert error(guests=9) == "too_many_guests"
    assert error(check_out=stay()["check_in"]) == "bad_dates"
    assert error(check_in="2020-01-01") == "past_date"
    assert client.post("/api/bookings", json=stay(pay_method="paypal")).status_code == 422
    too_long = stay(pay_method="mtn", transaction_number="1" * 41)
    assert client.post("/api/bookings", json=too_long).status_code == 422
    assert count(BookingRecord) == 0


def test_search_in_french_and_german(client):
    def ids(q):
        return [p["id"] for p in client.get("/api/places", params={"q": q}).json()]

    assert ids("maison à Alep") == ["stone-house"]
    assert ids("ferme Tartous") == ["farm-with-pool"]
    assert ids("mer Lattaquie") == ["sea-view-apartment"]
    assert ids("Bauernhof Hama") == ["riverside-farmhouse"]
    assert ids("Bauernhöfe") == ["riverside-farmhouse", "farm-with-pool"]
    assert ids("Haus in Damaskus") == ["courtyard-house"]
    assert ids("Palmyre") == ["desert-guesthouse"]
    assert ids("summer") == []


def test_all_listing_text_exists_in_every_language(client):
    meta = client.get("/api/meta").json()
    texts = [row["name"] for table in (meta["cities"], meta["types"]) for row in table.values()]  # aliases are search words, not shown
    texts += [city["landmark"] for city in meta["cities"].values()]
    texts += [p[field] for p in client.get("/api/places").json() for field in ("name", "where", "about")]

    for text in texts:
        assert set(text) == {"en", "ar", "fr", "de"} and all(text.values()), text
