from datetime import timedelta

from app.clock import syria_today
from tests.helpers import account, book, live_place, sign_in

DAY_USE = {"day_use_price": 40, "day_start": "10:00", "day_end": "20:00"}


def day_place(client):
    account(client, "host@example.com")
    place_id = live_place(client, price=50)
    assert client.patch(f"/api/host/places/{place_id}", json=DAY_USE).status_code == 200
    return place_id


def in_days(n: int) -> str:
    return str(syria_today() + timedelta(days=n))


def day_quote(client, place_id, day, guests=4):
    return client.post("/api/quotes", json={"place_id": place_id, "check_in": day, "guests": guests, "kind": "day"})


def day_booking(client, place_id, day, **extra):
    body = {"place_id": place_id, "check_in": day, "guests": 4, "kind": "day", "pay_method": "card", **extra}
    return client.post("/api/bookings", json=body)


def accept(client, reference):
    sign_in(client, "host@example.com")
    response = client.post(f"/api/host/requests/{reference}/accept")
    client.cookies.clear()
    return response


def test_place_shows_day_use_price_and_hours(client):
    place_id = day_place(client)
    place = client.get(f"/api/places/{place_id}").json()
    assert (place["day_use_price"], place["day_start"], place["day_end"]) == (40, "10:00", "20:00")


def test_day_use_quote(client):
    place_id = day_place(client)
    response = day_quote(client, place_id, in_days(5))
    assert response.status_code == 200
    q = response.json()
    assert q["kind"] == "day" and q["nights"] == 0 and q["total"] == 40 and q["pay_now"] == 4 and q["pay_on_arrival"] == 36
    assert q["breakdown"] == [{"date": in_days(5), "price": 40, "rate": "day"}]
    assert (q["day_start"], q["day_end"]) == ("10:00", "20:00")


def test_day_use_rules(client):
    place_id = day_place(client)
    assert day_quote(client, place_id, in_days(-1)).json()["detail"] == "past_date"
    assert day_quote(client, place_id, in_days(3), guests=7).json()["detail"] == "too_many_guests"
    client.post(f"/api/host/places/{place_id}/block", json={"dates": [in_days(6)]})
    assert day_quote(client, place_id, in_days(6)).json()["detail"] == "dates_blocked"

    other = live_place(client)
    assert day_quote(client, other, in_days(3)).json()["detail"] == "no_day_use"


def test_min_nights_does_not_apply_to_day_use(client):
    place_id = day_place(client)
    client.patch(f"/api/host/places/{place_id}", json={"min_nights": 3})
    assert day_quote(client, place_id, in_days(3)).status_code == 200


def test_accepted_day_use_blocks_that_day_only(client):
    place_id = day_place(client)
    account(client, "guest@example.com", role="guest")
    first = day_booking(client, place_id, in_days(5))
    assert first.status_code == 201 and first.json()["total"] == 40
    # Pending requests do not hold the day yet.
    assert day_booking(client, place_id, in_days(5)).status_code == 201
    assert accept(client, first.json()["reference"]).status_code == 200
    sign_in(client, "guest@example.com")

    assert day_quote(client, place_id, in_days(5)).json()["detail"] == "dates_taken"
    assert day_quote(client, place_id, in_days(6)).status_code == 200
    # An overnight stay covering that date conflicts; one leaving that morning does not.
    assert book(client, place_id, start_in_days=4, nights=2).json()["detail"] == "dates_taken"
    assert book(client, place_id, start_in_days=5, nights=1).json()["detail"] == "dates_taken"
    assert book(client, place_id, start_in_days=3, nights=2).status_code == 201
    assert book(client, place_id, start_in_days=6, nights=2).status_code == 201


def test_accepted_stay_blocks_day_use(client):
    place_id = day_place(client)
    account(client, "guest@example.com", role="guest")
    stay = book(client, place_id, start_in_days=5, nights=2).json()["reference"]
    pending_day = day_booking(client, place_id, in_days(6)).json()["reference"]
    assert accept(client, stay).status_code == 200

    assert day_quote(client, place_id, in_days(5)).json()["detail"] == "dates_taken"
    assert day_quote(client, place_id, in_days(6)).json()["detail"] == "dates_taken"
    assert day_quote(client, place_id, in_days(7)).status_code == 200  # check-out day
    assert day_quote(client, place_id, in_days(4)).status_code == 200
    # The host cannot accept a day-use request for a date now taken.
    assert accept(client, pending_day).json()["detail"] == "dates_taken"


def test_host_sees_day_use_requests(client):
    place_id = day_place(client)
    account(client, "guest@example.com", role="guest")
    day_booking(client, place_id, in_days(5))
    sign_in(client, "host@example.com")
    request = client.get("/api/host/requests").json()[0]
    assert request["kind"] == "day" and request["check_in"] == in_days(5) and request["guests"] == 4
    day = syria_today() + timedelta(days=5)
    days = client.get(f"/api/host/places/{place_id}/calendar", params={"month": day.strftime("%Y-%m")}).json()["days"]
    assert next(d for d in days if d["date"] == in_days(5))["status"] == "pending"


def test_day_use_filter(client):
    place_id = day_place(client)
    found = client.get("/api/places", params={"day_use": "1"}).json()
    assert place_id in [p["id"] for p in found]
    assert all(p["day_use_price"] for p in found)
    assert len(client.get("/api/places").json()) > len(found)
    assert client.get("/api/places", params={"day_use": "0"}).json() == client.get("/api/places").json()


def test_hours_must_make_sense(client):
    account(client, "host@example.com")
    place_id = live_place(client)
    bad = client.patch(f"/api/host/places/{place_id}", json={"day_use_price": 30, "day_start": "20:00", "day_end": "10:00"})
    assert bad.status_code == 422
    assert client.patch(f"/api/host/places/{place_id}", json={"day_start": "25:00"}).status_code == 422


def test_booking_for_someone_else(client):
    account(client, "host@example.com")
    place_id = live_place(client)
    account(client, "booker@example.com", role="guest")
    start = syria_today() + timedelta(days=7)
    body = {"place_id": place_id, "check_in": str(start), "check_out": str(start + timedelta(days=2)),
            "guests": 2, "pay_method": "card"}

    missing = client.post("/api/bookings", json={**body, "for_name": "Grandma Huda"})
    assert missing.status_code == 400 and missing.json()["detail"] == "need_guest_details"
    bad = client.post("/api/bookings", json={**body, "for_name": "Grandma Huda", "for_phone": "call me"})
    assert bad.status_code == 400 and bad.json()["detail"] == "bad_phone"
    ok = client.post("/api/bookings", json={**body, "for_name": " Grandma Huda ", "for_phone": "+963 944 123 456"})
    assert ok.status_code == 201
    client.post("/api/bookings", json=body)

    sign_in(client, "host@example.com")
    requests = client.get("/api/host/requests").json()
    other = next(r for r in requests if r["for_name"])
    assert (other["for_name"], other["for_phone"], other["guest_name"]) == ("Grandma Huda", "+963 944 123 456", "booker")
    assert sum(1 for r in requests if r["for_name"] is None) == 1
