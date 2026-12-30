"""The trip agents (app/features/trip_agents.py): planner, one specialist per step, budget checker."""

import json
from datetime import date, timedelta
from pathlib import Path

import pytest

from app import gemini
from app.clock import syria_today
from app.features import trip_agents, trip_builder

LEGS = [{"kind": "ride", "from_place": "airport_damascus", "to_place": "damascus"}, {"kind": "stay", "city": "damascus", "nights": 3},
        {"kind": "car", "city": "damascus", "days": 2}, {"kind": "guide", "city": "damascus", "length": "full"}]


@pytest.fixture(autouse=True)
def no_real_model(monkeypatch):
    gemini.reset_failure()
    monkeypatch.setattr(trip_agents, "has_credentials", lambda: False)

    def refuse(*args, **kwargs):
        raise AssertionError("a test reached the real model")

    monkeypatch.setattr(trip_agents, "ask_pick", refuse)
    monkeypatch.setattr(trip_builder, "ask_model", refuse)
    monkeypatch.setattr(trip_agents, "suggest_trip", refuse)


@pytest.fixture
def homes(client):
    """The seed has one home per city: add the example homes so that there is something to choose between."""
    from app.db import SessionLocal
    from app.load_demo_places import add_demo_places

    with SessionLocal() as db:
        add_demo_places(db)


def run(client, **body):
    response = client.post("/api/trip-agents/plan", json=body)
    assert response.status_code == 200, response.text
    assert response.headers["content-type"].startswith("text/event-stream")
    return [json.loads(part[6:]) for part in response.text.split("\n\n") if part]


def results(events):
    picks = {e["index"]: e["pick"] for e in events if e["type"] == "step" and e["status"] == "done"}
    check = next(e for e in events if e["type"] == "checker" and e["status"] == "done")
    picks.update({s["index"]: s["pick"] for s in check["swaps"]})
    return picks, check


def test_the_same_dates_as_the_page():
    cases = json.loads((Path(__file__).parents[2] / "frontend/src/tripSchedule.cases.json").read_text(encoding="utf-8"))
    for case in cases:
        out = trip_agents.schedule(case["legs"], date.fromisoformat(case["start"]))
        assert [{k: leg[k].isoformat() for k in want} for leg, want in zip(out, case["dates"], strict=True)] == case["dates"]


def test_every_step_gets_a_pick_and_nothing_is_booked(client):
    from app.db import SessionLocal
    from app.features.services.models import ServiceBooking
    from app.models import BookingRecord

    events = run(client, legs=LEGS, travellers=2)
    picks, check = results(events)
    assert events[-1]["type"] == "done" and sorted(picks) == [0, 1, 2, 3] and check["missing"] == []
    assert check["total"] == round(sum(p["price"] for p in picks.values()), 2)
    with SessionLocal() as db:
        assert db.query(BookingRecord).count() == 0 and db.query(ServiceBooking).count() == 0


def test_the_specialists_use_the_models_choice_and_ignore_an_invented_one(client, homes, monkeypatch):
    seen = []

    def pick(kind, wishes, options, lang):
        seen.append(kind)
        assert wishes == "somewhere quiet" and all(o["price_usd"] > 0 for o in options)
        return {"id": "made-up" if kind == "guide" else options[-1]["id"], "reason": f"the {kind} one"}

    monkeypatch.setattr(trip_agents, "has_credentials", lambda: True)
    monkeypatch.setattr(trip_agents, "ask_pick", pick)
    events = run(client, legs=LEGS, message="somewhere quiet")
    steps = {e["index"]: e for e in events if e["type"] == "step" and e["status"] == "done"}
    assert steps[1]["pick"]["reason"] == "the stay one" and steps[1]["by"] == "agent"
    assert steps[3]["by"] == "rules" and steps[3]["pick"]["reason"] == ""
    assert set(seen) == {"ride", "stay", "car", "guide"}


def test_a_failing_model_still_gives_a_trip(client, monkeypatch):
    def broken(*args):
        raise RuntimeError("503 UNAVAILABLE")

    monkeypatch.setattr(trip_agents, "has_credentials", lambda: True)
    monkeypatch.setattr(trip_agents, "ask_pick", broken)
    events = run(client, legs=LEGS)
    assert events[-1]["type"] == "done" and len(results(events)[0]) == 4


def test_the_checker_swaps_to_cheaper_and_says_when_it_still_does_not_fit(client, homes, monkeypatch):
    monkeypatch.setattr(trip_agents, "has_credentials", lambda: True)  # a specialist with expensive taste
    monkeypatch.setattr(trip_agents, "ask_pick", lambda kind, wishes, options, lang: {"id": max(options, key=lambda o: o["price_usd"])["id"], "reason": "x"})
    free, check = results(run(client, legs=LEGS))
    roomy = results(run(client, legs=LEGS, budget=100_000))[1]
    assert roomy["swaps"] == [] and roomy["over"] == 0
    picks, check = results(run(client, legs=LEGS, budget=1))
    assert check["swaps"] and check["total"] < sum(p["price"] for p in free.values())
    assert check["over"] == round(check["total"] - 1, 2)


def test_the_planner_reads_words(client, monkeypatch):
    start = (syria_today() + timedelta(days=20)).isoformat()
    monkeypatch.setattr(trip_builder, "ask_model", lambda text: {"start_date": start, "travellers": 3, "legs": [
        {"kind": "stay", "city": "hama", "nights": 2, "stay_type": "farm"}]})
    events = run(client, message="a farm in Hama for two nights, three of us")
    planned = next(e for e in events if e["type"] == "planner" and e["status"] == "done")
    assert (planned["start"], planned["travellers"], len(planned["legs"])) == (start, 3, 1)
    assert results(events)[0][0]["item"]["city"] == "hama"


def test_with_no_place_named_the_planner_suggests_a_trip(client, monkeypatch):
    nothing = {"start_date": None, "travellers": None, "legs": []}
    monkeypatch.setattr(trip_builder, "ask_model", lambda text: nothing)
    monkeypatch.setattr(trip_agents, "suggest_trip", lambda text: {**nothing, "legs": [{"kind": "stay", "city": "hama", "nights": 4}]})
    events = run(client, message="a family trip for a few days")
    planned = next(e for e in events if e["type"] == "planner" and e["status"] == "done")
    assert planned["suggested"] is True and events[-1]["type"] == "done"
    monkeypatch.setattr(trip_agents, "suggest_trip", lambda text: nothing)  # not about travelling at all
    assert run(client, message="what is two plus two")[-1] == {"type": "error", "code": "trip_not_understood"}


def test_no_ai_to_read_words_and_bad_requests(client, monkeypatch):
    monkeypatch.setattr(trip_builder, "ask_model", lambda text: (_ for _ in ()).throw(RuntimeError("no_ai")))
    assert run(client, message="three days in Tartus")[-1] == {"type": "error", "code": "ai_unavailable"}
    assert client.post("/api/trip-agents/plan", json={}).status_code == 422
    assert client.post("/api/trip-agents/plan", json={"legs": LEGS, "start": "2020-01-01"}).json()["detail"] == "past_date"


def test_each_address_has_a_limit(client):
    codes = [client.post("/api/trip-agents/plan", json={"legs": LEGS[:1]}).status_code for _ in range(trip_agents.PER_IP_HOUR + 1)]
    assert codes[-1] == 429 and set(codes[:-1]) == {200}


def test_nobody_is_offered_their_own_car_ride_or_tour(client):
    """Booking your own listing is refused (own_listing), so the agents must not choose it: not first, and not to save money."""
    from sqlalchemy import select

    from app.db import SessionLocal
    from app.features.services.models import ServiceListing
    from app.models import User
    from tests.helpers import account

    def services(**body):
        picks, check = results(run(client, legs=LEGS, **body))
        return {i: picks[i]["item"]["id"] for i in (0, 2, 3) if i in picks}, check

    account(client, "driver@example.com")
    first, _ = services()
    assert sorted(first) == [0, 2, 3]
    with SessionLocal() as db:
        me = db.scalar(select(User.id).where(User.email == "driver@example.com"))
        for listing in db.scalars(select(ServiceListing).where(ServiceListing.id.in_(first.values()))):
            listing.owner_id = me
        db.commit()
    for budget in ({}, {"budget": 1}):
        chosen, _ = services(**budget)
        assert not set(chosen.values()) & set(first.values())
    with SessionLocal() as db:  # every one is theirs: the step is left open, the stay is still planned
        for listing in db.scalars(select(ServiceListing)):
            listing.owner_id = me
        db.commit()
    chosen, check = services()
    assert chosen == {} and check["missing"] == [0, 2, 3]
    client.cookies.clear()
    assert sorted(services()[0]) == [0, 2, 3], "someone else can still be offered them"
