"""Faults the testing agents found in the orchestrator and restaurants, each with the test that was missing."""

import json
from datetime import timedelta

import pytest

from app import gemini
from app.clock import syria_today
from app.db import SessionLocal
from app.expiry import expire_stale
from app.features import trip_agents, trip_builder
from app.features.medical_agents import is_medical
from app.features.services.models import ServiceListing
from tests.helpers import account, sign_in, verify_phone

DAY = syria_today() + timedelta(days=10)


@pytest.fixture(autouse=True)
def no_real_model(monkeypatch):
    gemini.reset_failure()
    monkeypatch.setattr(trip_agents, "has_credentials", lambda: False)


def restaurant(client, seats=40, **extra):
    account(client, "cook@example.com", verified=False)
    verify_phone("cook@example.com")
    body = {"city": "hama", "cuisine": "syrian", "title": {"en": "Kitchen"}, "seats": seats, **extra}
    made = client.post("/api/provider/restaurants", json=body)
    assert made.status_code == 201, made.text
    assert client.post(f"/api/provider/restaurants/{made.json()['id']}/publish").status_code == 200
    return made.json()["id"]


def ask(client, row, **changes):
    return client.post("/api/restaurants/bookings", json={"restaurant_id": row, "date": str(DAY), "time": "19:00", "people": 2, "pay_method": "card", **changes})


def test_one_accepted_table_does_not_decline_the_others_that_day(client):
    row = restaurant(client)
    account(client, "a@example.com", role="guest")
    first = ask(client, row, time="13:00").json()["reference"]
    account(client, "b@example.com", role="guest")
    ask(client, row, time="20:00")
    sign_in(client, "cook@example.com")
    assert client.post(f"/api/services/requests/{first}/accept").status_code == 200
    with SessionLocal() as db:
        expire_stale(db)
    sign_in(client, "b@example.com")
    assert client.get("/api/services/trips").json()[0]["status"] == "pending"


def test_a_table_holds_its_seats_for_ninety_minutes(client):
    row = restaurant(client, seats=20)
    account(client, "a@example.com", role="guest")
    assert ask(client, row, people=20).status_code == 201
    account(client, "b@example.com", role="guest")
    for time in ("18:00", "18:30", "19:30", "20:00"):
        assert ask(client, row, time=time).json()["detail"] == "no_table", time
    assert ask(client, row, time="20:30").status_code == 201
    assert ask(client, row, time="17:30").status_code == 201


def test_accept_looks_at_the_restaurant_as_it_is_now(client):
    row = restaurant(client, seats=40)
    refs = []
    for who in ("a", "b"):
        account(client, f"{who}@example.com", role="guest")
        refs.append(ask(client, row, people=10).json()["reference"])
    with SessionLocal() as db:
        listing = db.get(ServiceListing, row)
        listing.attributes = {**listing.attributes, "seats": 10}
        db.commit()
    sign_in(client, "cook@example.com")
    assert client.post(f"/api/services/requests/{refs[0]}/accept").status_code == 200
    assert client.post(f"/api/services/requests/{refs[1]}/accept").json()["detail"] == "no_table"
    with SessionLocal() as db:
        listing = db.get(ServiceListing, row)
        listing.attributes = {**listing.attributes, "seats": 40, "closed_days": [DAY.weekday()]}
        db.commit()
    assert client.post(f"/api/services/requests/{refs[1]}/accept").json()["detail"] == "closed_that_day"


def test_one_guest_cannot_fill_a_restaurant_for_free(client):
    row = restaurant(client)
    account(client, "a@example.com", role="guest")
    first = ask(client, row, note="1")
    assert ask(client, row, note="2").json()["detail"] == "already_reserved"
    assert ask(client, row, note="1").json()["reference"] == first.json()["reference"], "a retry is still the first one"
    codes = [ask(client, row, date=str(DAY + timedelta(days=n))).status_code for n in range(1, 12)]
    assert codes.count(201) == 9 and codes[-1] == 429


def test_a_restaurant_may_close_at_midnight(client):
    row = restaurant(client, opens="18:00", closes="00:00")
    assert client.get(f"/api/restaurants/{row}/times", params={"day": str(DAY)}).json()[-1] == "23:00"


HEALTH = ["dialysis in Damascus", "I need chemotherapy", "heart disease", "IVF in Aleppo", "two surgeries", "which hospitals are good", "عندي سرطان", "مرتي حامل",
          "غسيل كلى", "des médecins à Damas", "les cliniques", "ma grossesse", "gute Ärzte", "zwei Kliniken", "eine schwangere Frau", "Krebs", "my mother needs insulin",
          "severe allergies", "I use a wheelchair", "عندي حساسية", "بدي دوا للسكري", "I feel sick", "my tooth hurts", "veneers in Damascus", "crowns for my teeth",
          "ضرسي عم يوجعني", "زراعة أسنان بالشام", "LASIK in Aleppo"]
SIGHTS = ["see the crown jewels", "the Museum of Medicine in the old Bimaristan", "a spa treatment", "we want to check up on our family", "a laser show and whitening sand",
          "زيارة الأقارب بأعيادها", "جامع سنان باشا", "a bleaching sun", "Operation Palmyra memorial", "متحف الطب", "a painting workshop", "eye-catching old houses"]


@pytest.mark.parametrize("words", HEALTH)
def test_health_words(words):
    assert is_medical(words)


@pytest.mark.parametrize("words", SIGHTS)
def test_ordinary_words(words):
    assert not is_medical(words)


def run(client, **body):
    out = client.post("/api/trip-agents/plan", json=body)
    assert out.status_code == 200, out.text
    events = [json.loads(p[6:]) for p in out.text.split("\n\n") if p]
    return {e["index"]: e for e in events if e["type"] == "step" and e["status"] != "searching"}, events


STAY = {"kind": "stay", "city": "damascus", "nights": 3}
TABLE = {"kind": "table", "city": "damascus"}


def test_two_dinners_are_two_evenings_and_one_evening_means_lunch_too(client):
    steps, _ = run(client, legs=[STAY, TABLE, TABLE], start=str(DAY))
    assert steps[1]["pick"]["item"]["date"] != steps[2]["pick"]["item"]["date"]
    steps, _ = run(client, legs=[{**STAY, "nights": 1}, TABLE, TABLE], start=str(DAY))
    assert steps[1]["pick"]["item"]["time"] != steps[2]["pick"]["item"]["time"]


def test_a_skipped_step_stays_skipped_and_a_refusal_is_not_offered_again(client):
    guide = {"kind": "guide", "city": "damascus", "length": "full"}
    steps, events = run(client, legs=[STAY, guide], change="cheaper", keep=[None, "skip"], total=500)
    assert steps[1]["status"] == "skipped"
    check = next(e for e in events if e["type"] == "checker" and e["status"] == "done")
    assert check["missing"] == [] and check["budget"] is None and check["over"] == 0
    first = run(client, legs=[STAY])[0][0]["pick"]["item"]["id"]
    assert run(client, legs=[STAY], avoid=[first])[0][0].get("pick", {}).get("item", {}).get("id") != first


def test_keep_stays_beside_its_step_when_one_is_dropped():
    legs, keep = trip_builder.clean_legs_with([{"kind": "stay", "city": "nowhere"}, {"kind": "stay", "city": "hama"}, {"kind": "guide", "city": "hama"}], ["a", "b", "c"])
    assert [leg["kind"] for leg in legs] == ["stay", "guide"] and keep == ["b", "c"]


def test_odd_types_in_a_step_are_not_a_server_error(client):
    assert trip_builder.clean_legs([{"kind": "stay", "city": ["homs"]}, "x"]) == []
    assert trip_builder.clean_legs([{"kind": "stay", "city": "homs", "nights": "two"}])[0]["nights"] == 2


def test_a_change_of_day_or_people_is_used(client, monkeypatch):
    monkeypatch.setattr(trip_agents, "has_credentials", lambda: True)
    later = (DAY + timedelta(days=5)).isoformat()
    monkeypatch.setattr(trip_agents, "ask_change", lambda legs, text: {"legs": legs, "start_date": later, "travellers": 5})
    monkeypatch.setattr(trip_agents, "ask_pick", lambda *a: {"id": "", "reason": ""})
    _, events = run(client, legs=[STAY], start=str(DAY), change="we are 5 now, arrive 5 days later")
    planned = next(e for e in events if e["type"] == "planner" and e["status"] == "done")
    assert (planned["start"], planned["travellers"]) == (later, 5)


@pytest.mark.parametrize("words, is_it", [("cheaper", True), ("Make it cheaper", True), ("خليها أرخص", True), ("bitte günstiger", True),
                                          ("add a dinner, somewhere cheaper", False), ("a cheaper car but keep the hotel", False)])
def test_cheaper_means_the_whole_request(words, is_it):
    assert bool(trip_agents.CHEAPER.search(words)) == is_it


def test_too_many_for_a_table_is_said(client):
    assert run(client, legs=[STAY, TABLE], travellers=21)[0][1]["reason"] == "too_many"


def test_a_house_near_restaurants_is_a_house():
    from app.features.assistant import wanted_service

    assert wanted_service("a house near restaurants") != "restaurants"
    assert wanted_service("restaurants in Damascus") == "restaurants"
