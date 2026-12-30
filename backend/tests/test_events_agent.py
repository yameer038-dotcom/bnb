"""The events agent: an event is a step of a trip like any other. Nothing is booked."""

import json
from datetime import date, timedelta

import pytest

from app import gemini
from app.clock import syria_today
from app.features import trip_agents, trip_builder

START = syria_today() + timedelta(days=20)


@pytest.fixture(autouse=True)
def no_real_model(monkeypatch):
    gemini.reset_failure()
    monkeypatch.setattr(trip_agents, "has_credentials", lambda: False)

    def refuse(*args, **kwargs):
        raise AssertionError("a test reached the real model")

    monkeypatch.setattr(trip_agents, "ask_pick", refuse)
    monkeypatch.setattr(trip_builder, "ask_model", refuse)
    monkeypatch.setattr(trip_agents, "suggest_trip", refuse)


def run(client, legs, **body):
    response = client.post("/api/trip-agents/plan", json={"legs": legs, "start": START.isoformat(), **body})
    assert response.status_code == 200, response.text
    events = [json.loads(part[6:]) for part in response.text.split("\n\n") if part]
    return {e["index"]: e for e in events if e["type"] == "step" and e["status"] in ("done", "nothing")}, events


def event_city(client) -> str:
    return client.get("/api/events", params={"start": START.isoformat(), "end": (START + timedelta(days=13)).isoformat()}).json()[0]["city"]


def test_an_event_step_is_kept_and_dated_with_the_stay(client):
    legs = trip_builder.clean_legs([{"kind": "stay", "city": "hama", "nights": 3}, {"kind": "event", "city": "hama", "category": "music"},
                                    {"kind": "event", "city": "nowhere"}, {"kind": "event", "city": "hama", "category": "no such"}])
    assert legs == [{"kind": "stay", "city": "hama", "nights": 3, "stay_type": None}, {"kind": "event", "city": "hama", "category": "music"},
                    {"kind": "event", "city": "hama", "category": None}]
    dated = trip_agents.schedule(legs, date(2030, 3, 30))
    assert (dated[1]["start"], dated[1]["end"]) == (date(2030, 3, 30), date(2030, 4, 2))
    alone = trip_agents.schedule([{"kind": "event", "city": "hama"}], date(2030, 3, 30))
    assert (alone[0]["start"], alone[0]["end"]) == (date(2030, 3, 30), date(2030, 3, 31))


def test_it_picks_a_real_event_on_a_day_of_the_stay_with_the_price_of_everyones_tickets(client):
    city = event_city(client)
    steps, events = run(client, [{"kind": "stay", "city": city, "nights": 14}, {"kind": "event", "city": city}], travellers=3)
    pick = steps[1]["pick"]
    assert START.isoformat() <= pick["item"]["date"] < (START + timedelta(days=14)).isoformat()
    assert pick["price"] == 3 * pick["item"]["tickets"]["standard"] == pick["item"]["ticket_total"]
    quote = client.post("/api/events/quote", json={"event_id": pick["item"]["id"], "date": pick["item"]["date"], "tickets": {"standard": 3}})
    assert quote.status_code == 200 and quote.json()["total"] == pick["price"]
    assert [e for e in events if e["type"] == "checker" and e["status"] == "done"][0]["total"] >= pick["price"]


def test_an_event_with_too_few_seats_or_on_other_days_is_not_offered(client):
    city = event_city(client)
    assert run(client, [{"kind": "event", "city": city}], travellers=30)[0][0]["status"] in ("done", "nothing")
    from app.db import SessionLocal
    from app.features.services.models import ServiceListing

    with SessionLocal() as db:
        for row in db.query(ServiceListing).filter(ServiceListing.service == "events"):
            row.attributes = {**row.attributes, "capacity": 1}
        db.commit()
    assert run(client, [{"kind": "stay", "city": city, "nights": 14}, {"kind": "event", "city": city}], travellers=2)[0][1]["status"] == "nothing"


def test_without_a_stay_the_window_can_be_several_days(client):
    legs = trip_builder.clean_legs([{"kind": "event", "city": "hama", "days": 7}, {"kind": "table", "city": "hama", "days": 99}])
    assert [leg["days"] for leg in legs] == [7, 14]
    dated = trip_agents.schedule(legs[:1], date(2030, 3, 30))
    assert (dated[0]["start"], dated[0]["end"]) == (date(2030, 3, 30), date(2030, 4, 6))
