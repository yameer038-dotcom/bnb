"""Restaurants: a table for a date and a time; free to reserve; the restaurant answers."""

from datetime import timedelta

import pytest

from app.clock import syria_today
from tests.helpers import account, sign_in, verify_phone

DAY = syria_today() + timedelta(days=10)
ID = "restaurant-ex-001"


def ask(client, **changes):
    body = {"restaurant_id": ID, "date": str(DAY), "time": "19:00", "people": 4, "pay_method": "card", **changes}
    return client.post("/api/restaurants/bookings", json=body)


def test_the_list_and_one_restaurant(client):
    found = client.get("/api/restaurants").json()
    assert len(found) == 10 and all(r["status"] == "live" and r["price_per_person"] == r["price"] for r in found)
    assert {r["city"] for r in client.get("/api/restaurants", params={"city": "hama"}).json()} == {"hama"}
    assert {r["cuisine"] for r in client.get("/api/restaurants", params={"cuisine": "seafood"}).json()} == {"seafood"}
    assert client.get(f"/api/restaurants/{ID}").json()["id"] == ID
    assert client.get("/api/restaurants/nothing").json()["detail"] == "restaurant_not_found"
    assert "restaurants" in [s["key"] for s in client.get("/api/services").json()]


def test_times_are_half_hours_until_an_hour_before_closing(client):
    times = client.get(f"/api/restaurants/{ID}/times", params={"day": str(DAY)}).json()
    assert times[0] == "12:00" and times[-1] == "22:30" and "19:30" in times
    assert client.get(f"/api/restaurants/{ID}/times", params={"day": str(syria_today() - timedelta(days=1))}).json() == []


def test_a_table_costs_nothing_and_waits_for_the_restaurant(client):
    quote = client.post("/api/restaurants/quote", json={"restaurant_id": ID, "date": str(DAY), "time": "19:00", "people": 4}).json()
    assert (quote["total"], quote["pay_now"], quote["estimate"]) == (0, 0, 60)
    assert ask(client).status_code == 401
    account(client, "guest@example.com", role="guest")
    first = ask(client)
    assert first.status_code == 201 and first.json()["status"] == "pending"
    assert ask(client).json()["reference"] == first.json()["reference"], "sent twice is one table"
    mine = client.get("/api/services/trips").json()
    assert [(t["service"], t["kind"], t["total"], t["details"]["time"], t["details"]["people"]) for t in mine] == [("restaurants", "table", 0, "19:00", 4)]


@pytest.mark.parametrize("changes, code", [({"date": str(syria_today() - timedelta(days=1))}, "past_date"), ({"date": str(syria_today() + timedelta(days=900))}, "too_far_ahead"),
                                           ({"time": "23:00"}, "not_at_that_time"), ({"time": "08:00"}, "not_at_that_time")])
def test_refused_requests(client, changes, code):
    account(client, "guest@example.com", role="guest")
    assert ask(client, **changes).json()["detail"] == code


@pytest.mark.parametrize("changes", [{"people": 0}, {"people": 21}, {"time": "19:10"}, {"time": "25:00"}, {"note": "x" * 161}])
def test_bad_input_is_refused(client, changes):
    account(client, "guest@example.com", role="guest")
    assert ask(client, **changes).status_code == 422


def test_a_closed_day(client):
    friday = DAY + timedelta(days=(4 - DAY.weekday()) % 7)
    account(client, "guest@example.com", role="guest")
    assert ask(client, restaurant_id="restaurant-ex-006", date=str(friday)).json()["detail"] == "closed_that_day"
    assert client.get("/api/restaurants/restaurant-ex-006/times", params={"day": str(friday)}).json() == []


def test_requests_hold_the_seats_of_their_time_only(client):
    # 60 seats: three tables of 20 fill 19:00
    for n in range(3):
        account(client, f"guest{n}@example.com", role="guest")
        assert ask(client, people=20).status_code == 201
    account(client, "late@example.com", role="guest")
    assert ask(client, people=1).json()["detail"] == "no_table"
    assert "19:00" not in client.get(f"/api/restaurants/{ID}/times", params={"day": str(DAY)}).json()
    assert ask(client, people=2, time="20:00").status_code == 201
    sign_in(client, "guest0@example.com")
    reference = client.get("/api/services/trips").json()[0]["reference"]
    assert client.post(f"/api/services/trips/{reference}/cancel").status_code == 200
    sign_in(client, "late@example.com")
    assert ask(client, people=20).status_code == 201, "a cancelled table frees its seats"


def test_an_owner_adds_publishes_and_answers(client):
    account(client, "cook@example.com", verified=False)
    body = {"city": "hama", "cuisine": "syrian", "title": {"en": "My kitchen"}, "opens": "12:00", "closes": "20:00", "seats": 4}
    made = client.post("/api/provider/restaurants", json=body)
    assert made.status_code == 201 and made.json()["status"] == "draft"
    row = made.json()["id"]
    assert client.post(f"/api/provider/restaurants/{row}/publish").json()["detail"] == "phone_not_verified"
    verify_phone("cook@example.com")
    assert client.post(f"/api/provider/restaurants/{row}/publish").json()["status"] == "live"
    assert ask(client, restaurant_id=row, people=2).json()["detail"] == "own_listing"
    account(client, "guest@example.com", role="guest")
    first = ask(client, restaurant_id=row, people=3, time="12:00").json()["reference"]
    sign_in(client, "cook@example.com")
    assert client.post(f"/api/services/requests/{first}/accept").status_code == 200
    sign_in(client, "guest@example.com")
    assert client.get("/api/services/trips").json()[0]["status"] == "accepted"
    assert ask(client, restaurant_id=row, people=1, time="12:30").status_code == 201, "another time is still free"


@pytest.mark.parametrize("bad", [{"closes": "12:30"}, {"opens": "12:15"}, {"seats": 0}, {"closed_days": [7]}, {"closed_days": [0, 1, 2, 3, 4, 5, 6]}, {"cuisine": "no such"}])
def test_a_bad_listing_is_refused(client, bad):
    account(client, "cook@example.com")
    body = {"city": "hama", "cuisine": "syrian", "title": {"en": "x"}, **bad}
    assert client.post("/api/provider/restaurants", json=body).status_code == 422


def test_the_restaurant_agent_books_nothing_and_picks_a_real_free_table(client):
    import json

    response = client.post("/api/trip-agents/plan", json={"legs": [{"kind": "stay", "city": "damascus", "nights": 3}, {"kind": "table", "city": "damascus"}],
                                                          "travellers": 4, "start": str(DAY)})
    events = [json.loads(p[6:]) for p in response.text.split("\n\n") if p]
    pick = next(e for e in events if e["type"] == "step" and e["status"] == "done" and e["index"] == 1)["pick"]
    assert pick["price"] == 0 and pick["item"]["city"] == "damascus" and pick["item"]["estimate"] == 4 * pick["item"]["price_per_person"]
    assert str(DAY) <= pick["item"]["date"] < str(DAY + timedelta(days=3))
    asked = client.post("/api/restaurants/quote", json={"restaurant_id": pick["item"]["id"], "date": pick["item"]["date"], "time": pick["item"]["time"], "people": 4})
    assert asked.status_code == 200
    assert client.get("/api/services/trips").status_code == 401


def test_the_assistants_restaurant_tools(client):
    from app.db import SessionLocal
    from app.features import assistant

    with SessionLocal() as db:
        state = assistant._new_state()
        found = assistant.run_tool(db, "search_restaurants", {"city": "tartus", "cuisine": None, "date": str(DAY), "people": 2}, "en", state)
        assert found["found"] == 1
        args = {"restaurant_id": found["restaurants"][0]["id"], "date": str(DAY), "time": "19:00", "people": 2}
        assert assistant.run_tool(db, "propose_table", args, "en", state)["ready"] is True
        assert state["drafts"][0]["href"].startswith("#/restaurant/") and state["drafts"][0]["total_usd"] == 0
        assert assistant.run_tool(db, "propose_table", {**args, "time": "04:00"}, "en", state) == {"error": "not_at_that_time"}
        assert assistant.run_tool(db, "show_services", {"ids": [args["restaurant_id"]]}, "en", state)["shown"] == [args["restaurant_id"]]
        assert assistant.wanted_service("a table for two, dinner in Damascus") == "restaurants"
        assert len(assistant._service_fallback(db, "مطعم بطرطوس", "restaurants")["services"]) == 1


def test_a_shown_restaurant_comes_back_to_the_page_as_a_restaurant(client):
    from app.db import SessionLocal
    from app.features import assistant

    with SessionLocal() as db:
        state = assistant._new_state()
        assistant.run_tool(db, "show_services", {"ids": [ID]}, "en", state)
        assert assistant._result(db, state, "x")["services"][0]["cuisine"] == "syrian"
