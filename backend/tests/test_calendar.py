from datetime import date, timedelta

from app.clock import syria_today
from tests.helpers import account, book, live_place, sign_in


def next_monday(after_days=14) -> date:
    day = syria_today() + timedelta(days=after_days)
    return day + timedelta(days=(7 - day.weekday()) % 7)


def quote(client, place_id, check_in, nights, guests=2):
    body = {"place_id": place_id, "check_in": str(check_in), "check_out": str(check_in + timedelta(days=nights)), "guests": guests}
    return client.post("/api/quotes", json=body)


def calendar(client, place_id, day: date):
    response = client.get(f"/api/host/places/{place_id}/calendar", params={"month": day.strftime("%Y-%m")})
    assert response.status_code == 200
    return {d["date"]: d for d in response.json()["days"]}


def test_host_blocks_and_unblocks_dates(client):
    account(client, "host@example.com")
    place_id = live_place(client)
    day = syria_today() + timedelta(days=10)
    assert client.post(f"/api/host/places/{place_id}/block", json={"dates": [str(day)]}).status_code == 204
    assert calendar(client, place_id, day)[str(day)]["status"] == "blocked"

    response = quote(client, place_id, day - timedelta(days=1), 2)
    assert response.status_code == 409 and response.json()["detail"] == "dates_blocked"
    # Leaving on the blocked day is fine: that night is not stayed.
    assert quote(client, place_id, day - timedelta(days=2), 2).status_code == 200
    assert book(client, place_id, start_in_days=9, nights=2).json()["detail"] == "dates_blocked"

    assert client.post(f"/api/host/places/{place_id}/unblock", json={"dates": [str(day)]}).status_code == 204
    assert calendar(client, place_id, day)[str(day)]["status"] == "free"
    assert quote(client, place_id, day - timedelta(days=1), 2).status_code == 200


def test_cannot_block_past_dates(client):
    account(client, "host@example.com")
    place_id = live_place(client)
    yesterday = syria_today() - timedelta(days=1)
    response = client.post(f"/api/host/places/{place_id}/block", json={"dates": [str(yesterday)]})
    assert response.status_code == 400 and response.json()["detail"] == "past_date"


def test_only_the_owner_can_block_or_see_the_calendar(client):
    account(client, "host@example.com")
    place_id = live_place(client)
    day = str(syria_today() + timedelta(days=5))
    account(client, "other@example.com")
    assert client.post(f"/api/host/places/{place_id}/block", json={"dates": [day]}).json()["detail"] == "not_yours"
    assert client.post(f"/api/host/places/{place_id}/unblock", json={"dates": [day]}).status_code == 403
    assert client.get(f"/api/host/places/{place_id}/calendar").status_code == 403
    assert client.post(f"/api/host/places/{place_id}/seasons", json={"start": day, "end": day, "price": 9}).status_code == 403
    account(client, "guest@example.com", role="guest")
    assert client.post(f"/api/host/places/{place_id}/block", json={"dates": [day]}).json()["detail"] == "hosts_only"
    client.cookies.clear()
    assert client.post(f"/api/host/places/{place_id}/block", json={"dates": [day]}).status_code == 401


def test_calendar_shows_booked_pending_blocked_and_free(client):
    account(client, "host@example.com")
    place_id = live_place(client)
    account(client, "guest@example.com", role="guest")
    accepted = book(client, place_id, start_in_days=3, nights=1).json()["reference"]
    book(client, place_id, start_in_days=5, nights=1)
    sign_in(client, "host@example.com")
    client.post(f"/api/host/requests/{accepted}/accept")
    blocked = syria_today() + timedelta(days=7)
    client.post(f"/api/host/places/{place_id}/block", json={"dates": [str(blocked)]})

    statuses = {}
    for offset in (3, 4, 5, 7):
        day = syria_today() + timedelta(days=offset)
        statuses[offset] = calendar(client, place_id, day)[str(day)]["status"]
    assert statuses == {3: "booked", 4: "free", 5: "pending", 7: "blocked"}


def test_weekend_and_seasonal_prices_add_up(client):
    account(client, "host@example.com")
    place_id = live_place(client, price=50)
    assert client.patch(f"/api/host/places/{place_id}", json={"weekend_price": 80}).status_code == 200
    monday = next_monday()

    # Monday to next Monday: 5 week nights at 50, Friday and Saturday at 80.
    response = quote(client, place_id, monday, 7)
    assert response.status_code == 200
    q = response.json()
    assert q["nights"] == 7 and q["total"] == 5 * 50 + 2 * 80 and q["pay_now"] == 41
    rates = [n["rate"] for n in q["breakdown"]]
    assert rates == ["base"] * 4 + ["weekend", "weekend", "base"]
    assert q["breakdown"][4]["date"] == str(monday + timedelta(days=4))

    # A summer price for Wednesday to Friday wins over the weekend price.
    season = {"start": str(monday + timedelta(days=2)), "end": str(monday + timedelta(days=4)), "price": 100}
    response = client.post(f"/api/host/places/{place_id}/seasons", json=season)
    assert response.status_code == 201
    q = quote(client, place_id, monday, 7).json()
    assert [n["price"] for n in q["breakdown"]] == [50, 50, 100, 100, 100, 80, 50]
    assert q["total"] == 530 and q["pay_on_arrival"] == 477

    overlapping = {**season, "start": str(monday + timedelta(days=4)), "end": str(monday + timedelta(days=9))}
    assert client.post(f"/api/host/places/{place_id}/seasons", json=overlapping).json()["detail"] == "season_overlap"

    season_id = response.json()["id"]
    assert client.delete(f"/api/host/places/{place_id}/seasons/{season_id}").status_code == 204
    assert quote(client, place_id, monday, 7).json()["total"] == 410


def test_booking_saves_the_server_total(client):
    account(client, "host@example.com")
    place_id = live_place(client, price=50)
    client.patch(f"/api/host/places/{place_id}", json={"weekend_price": 70})
    monday = next_monday()
    account(client, "guest@example.com", role="guest")
    body = {"place_id": place_id, "check_in": str(monday + timedelta(days=4)), "check_out": str(monday + timedelta(days=6)),
            "guests": 2, "pay_method": "card", "total": 1}
    booking = client.post("/api/bookings", json=body)
    assert booking.status_code == 201 and booking.json()["total"] == 140 and booking.json()["pay_now"] == 14


def test_minimum_nights(client):
    account(client, "host@example.com")
    place_id = live_place(client)
    client.patch(f"/api/host/places/{place_id}", json={"min_nights": 3})
    start = syria_today() + timedelta(days=5)
    response = quote(client, place_id, start, 2)
    assert response.status_code == 400 and response.json()["detail"] == "min_nights"
    assert quote(client, place_id, start, 3).status_code == 200
    assert client.get(f"/api/places/{place_id}").json()["min_nights"] == 3


def test_existing_rules_still_apply(client):
    account(client, "host@example.com")
    place_id = live_place(client)
    assert quote(client, place_id, syria_today() - timedelta(days=1), 2).json()["detail"] == "past_date"
    assert quote(client, place_id, syria_today() + timedelta(days=3), 0).json()["detail"] == "bad_dates"
    assert quote(client, place_id, syria_today() + timedelta(days=3), 2, guests=7).json()["detail"] == "too_many_guests"
    no_check_out = {"place_id": place_id, "check_in": str(syria_today() + timedelta(days=3)), "guests": 2}
    assert client.post("/api/quotes", json=no_check_out).json()["detail"] == "bad_dates"


def test_bad_pricing_values_are_refused(client):
    account(client, "host@example.com")
    place_id = live_place(client)
    assert client.patch(f"/api/host/places/{place_id}", json={"weekend_price": 0}).status_code == 422
    assert client.patch(f"/api/host/places/{place_id}", json={"min_nights": 0}).status_code == 422
    day = str(syria_today() + timedelta(days=5))
    late = str(syria_today() + timedelta(days=4))
    assert client.post(f"/api/host/places/{place_id}/seasons", json={"start": day, "end": late, "price": 5}).json()["detail"] == "bad_dates"


def test_deleting_a_place_removes_its_blocks_and_seasons(client):
    from app.db import SessionLocal
    from app.features.calendar import BlockedDate, SeasonPrice

    account(client, "host@example.com")
    place_id = live_place(client)
    day = str(syria_today() + timedelta(days=5))
    client.post(f"/api/host/places/{place_id}/block", json={"dates": [day]})
    client.post(f"/api/host/places/{place_id}/seasons", json={"start": day, "end": day, "price": 5})
    assert client.delete(f"/api/host/places/{place_id}").status_code == 204
    with SessionLocal() as db:
        assert db.query(BlockedDate).count() == 0 and db.query(SeasonPrice).count() == 0
