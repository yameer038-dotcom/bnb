"""Nobody is offered their own home, car, ride or tour in a plan: booking it is refused (own_listing)."""

import json
from datetime import timedelta

import pytest
from sqlalchemy import select

from app.clock import syria_today
from tests.helpers import account

START = syria_today() + timedelta(days=40)


@pytest.fixture
def many(client):
    """Example homes too: the seed has one home per city."""
    from app.db import SessionLocal
    from app.load_demo_places import add_demo_places

    with SessionLocal() as db:
        add_demo_places(db)


def give(email, ids=None):
    """These listings (every one without `ids`) belong to this person."""
    from app.db import SessionLocal
    from app.features.services.models import ServiceListing
    from app.models import Place, User

    with SessionLocal() as db:
        me = db.scalar(select(User.id).where(User.email == email))
        for model in (Place, ServiceListing):
            for row in db.scalars(select(model)):
                if ids is None or row.id in ids:
                    row.owner_id = me
        db.commit()


def ready_made(client, **more):
    params = {"city": "damascus", "start": START, "end": START + timedelta(days=4), "guide": "full", **more}
    out = client.get("/api/trip-plan", params=params)
    assert out.status_code == 200, out.text
    return {key: [row["id"] for row in out.json()[key]] for key in ("stays", "cars", "arrival_rides", "departure_rides", "guides")}


def ids_of(plan):
    return {i for found in plan.values() for i in found}


@pytest.mark.parametrize("more, parts", [({"airport": "damascus"}, ("stays", "arrival_rides", "departure_rides", "guides")), ({"car": "self"}, ("stays", "cars", "guides"))])
def test_the_ready_made_trip_plan(client, many, more, parts):
    account(client, "me@example.com")
    before = ready_made(client, **more)
    assert all(before[p] for p in parts)
    give("me@example.com", ids_of(before))
    assert not ids_of(ready_made(client, **more)) & ids_of(before)
    client.cookies.clear()
    assert ready_made(client, **more) == before, "everyone else is still offered them"


def medical(client):
    clinic = client.get("/api/medical/clinics", params={"city": "damascus"}).json()[0]
    ask = {"clinic_id": clinic["id"], "procedure": clinic["procedures"][0]["key"], "start": START, "airport": "damascus"}
    out = client.get("/api/medical/plan", params=ask)
    assert out.status_code == 200, out.text
    return ask, out.json()


def offered(plan):
    return {row["id"] for part in ("stays", "arrival_rides", "departure_rides", "shuttle_rides") for row in plan[part]}


def test_the_medical_plan_and_its_request(client, many):
    account(client, "me@example.com")
    ask, before = medical(client)
    chosen = before["selected"]
    assert chosen["stay_id"] and chosen["arrival_driver"]
    give("me@example.com", offered(before))
    after = medical(client)[1]
    assert not offered(after) & offered(before)
    body = {**ask, "start": START.isoformat(), "phone": "+963944123456"}
    for part in ("stay_id", "arrival_driver"):  # one chosen before signing in, or sent by hand
        refused = client.post("/api/medical/trips", json={**body, part: chosen[part]})
        assert (refused.status_code, refused.json()["detail"]) == (403, "own_listing")
        seen = client.get("/api/medical/plan", params={**ask, part: chosen[part]})
        assert (seen.status_code, seen.json()["detail"]) == (403, "own_listing")
    sent = client.post("/api/medical/trips", json=body)
    assert sent.status_code == 201, sent.text


@pytest.mark.parametrize("budget", [None, 1])
def test_the_medical_agents(client, many, monkeypatch, budget):
    from app.features import medical_agents

    monkeypatch.setattr(medical_agents, "has_credentials", lambda: False)

    def trip():
        out = client.post("/api/medical/agents/plan", json={"message": "veneers in Damascus", "start": START.isoformat(), "budget": budget})
        return [json.loads(p[6:]) for p in out.text.split("\n\n") if p][-1]["trip"]

    account(client, "me@example.com")
    parts = ("stay_id", "arrival_driver", "departure_driver", "shuttle_driver")
    before = {trip()[p] for p in parts} - {""}
    assert before
    give("me@example.com", before)
    assert not {trip()[p] for p in parts} & before
