from datetime import date, timedelta

from app.clock import syria_today
from app.db import SessionLocal
from app.models import BookingRecord, Place


def stay(days_ahead=30, nights=3):
    start = syria_today() + timedelta(days=days_ahead)
    return {"check_in": str(start), "check_out": str(start + timedelta(days=nights))}


def test_without_dates_there_are_no_totals(client):
    assert all(p["stay_total"] is None for p in client.get("/api/places").json())


def test_totals_match_the_booking_price(client):
    with SessionLocal() as db:
        db.get(Place, "courtyard-house").weekend_price = 90
        db.commit()
    dates = stay(nights=7)  # a week always has a Friday and a Saturday
    found = {p["id"]: p for p in client.get("/api/places", params=dates).json()}
    quote = client.post("/api/quotes", json={"place_id": "courtyard-house", "guests": 1, **dates}).json()
    house = found["courtyard-house"]
    assert (house["stay_total"], house["stay_nights"]) == (quote["total"], 7)
    assert house["stay_total"] == 5 * 45 + 2 * 90


def test_places_that_cannot_be_booked_are_left_out(client):
    dates = stay()
    with SessionLocal() as db:
        db.get(Place, "stone-house").min_nights = 5
        db.add(BookingRecord(reference="T-1", place_id="courtyard-house", check_in=date.fromisoformat(dates["check_in"]),
                             check_out=date.fromisoformat(dates["check_out"]), guests=1, pay_method="card",
                             transaction_number="", total=1, pay_now=1, status="accepted"))
        db.commit()
    ids = [p["id"] for p in client.get("/api/places", params=dates).json()]
    assert "courtyard-house" not in ids and "stone-house" not in ids and ids

    big = client.get("/api/places", params={**dates, "guests": "8"}).json()
    assert big and all(p["max_guests"] >= 8 for p in big)


def test_search_gives_totals_too(client):
    found = client.get("/api/search", params={"q": "chalet latakia", **stay(nights=2)}).json()["places"]
    assert found and all(p["stay_total"] == 2 * p["price"] for p in found if not p["weekend_price"])


def test_bad_dates_are_refused(client):
    past = {"check_in": "2020-01-01", "check_out": "2020-01-03"}
    assert client.get("/api/places", params=past).json()["detail"] == "past_date"
    same = stay(nights=0)
    assert client.get("/api/places", params=same).json()["detail"] == "bad_dates"
    assert client.get("/api/places", params={**stay(), "check_out": "soon"}).json()["detail"] == "bad_dates"
    # Only one date given: ignored, not an error.
    assert client.get("/api/places", params={"check_in": stay()["check_in"]}).status_code == 200
