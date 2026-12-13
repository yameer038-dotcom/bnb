from datetime import date, timedelta

from fastapi.testclient import TestClient

from app.main import app

client = TestClient(app)


def stay(**overrides):
    start = date.today() + timedelta(days=7)
    body = {
        "place_id": "courtyard-house",
        "check_in": str(start),
        "check_out": str(start + timedelta(days=3)),
        "guests": 2,
    }
    return body | overrides


def ids(**params):
    return [p["id"] for p in client.get("/api/places", params=params).json()]


def test_search_in_both_languages():
    assert ids(q="chalet in latakia") == ["mountain-chalet"]
    assert ids(q="مزرعه حماة") == ["riverside-farmhouse"]
    assert ids(q="farmhouse tartous") == ["farm-with-pool"]
    assert ids(q="zzz") == []
    assert len(ids()) == 8


def test_quote():
    body = client.post("/api/quotes", json=stay()).json()
    assert (body["nights"], body["total"], body["pay_now"], body["pay_on_arrival"]) == (3, 135, 13.5, 121.5)


def test_booking_rules():
    def error(**overrides):
        body = stay(pay_method="shamcash") | overrides
        return client.post("/api/bookings", json=body).json()["detail"]

    assert error() == "need_transaction"
    assert error(guests=9) == "too_many_guests"
    assert error(check_out=stay()["check_in"]) == "bad_dates"
    assert error(check_in="2020-01-01") == "past_date"

    ok = client.post("/api/bookings", json=stay(pay_method="card"))
    assert ok.status_code == 201 and ok.json()["reference"].startswith("DEMO-")
    paypal = client.post("/api/bookings", json=stay(pay_method="paypal"))
    assert paypal.status_code == 422
