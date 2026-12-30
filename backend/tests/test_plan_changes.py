"""Changing a plan without starting over: what was not asked about keeps its choice."""

import json

import pytest

from app import gemini
from app.features import trip_agents, trip_builder

LEGS = [{"kind": "ride", "from_place": "airport_damascus", "to_place": "damascus"}, {"kind": "stay", "city": "damascus", "nights": 3},
        {"kind": "guide", "city": "damascus", "length": "full"}]


@pytest.fixture(autouse=True)
def no_real_model(monkeypatch):
    gemini.reset_failure()
    monkeypatch.setattr(trip_agents, "has_credentials", lambda: False)

    def refuse(*args, **kwargs):
        raise AssertionError("a test reached the real model")

    monkeypatch.setattr(trip_agents, "ask_pick", refuse)
    monkeypatch.setattr(trip_agents, "ask_change", refuse)
    monkeypatch.setattr(trip_builder, "ask_model", refuse)


@pytest.fixture
def homes(client):
    from app.db import SessionLocal
    from app.load_demo_places import add_demo_places

    with SessionLocal() as db:
        add_demo_places(db)


def run(client, **body):
    response = client.post("/api/trip-agents/plan", json=body)
    assert response.status_code == 200, response.text
    events = [json.loads(part[6:]) for part in response.text.split("\n\n") if part]
    picks = {e["index"]: e["pick"] for e in events if e["type"] == "step" and e["status"] == "done"}
    check = next((e for e in events if e["type"] == "checker" and e["status"] == "done"), None)
    if check:
        picks.update({s["index"]: s["pick"] for s in check["swaps"]})
    return picks, events


def dearest(client, legs):
    """The most expensive choice for every step, as a person might have picked."""
    from datetime import timedelta

    from app.clock import syria_today
    from app.db import SessionLocal

    with SessionLocal() as db:
        dated = trip_agents.schedule(trip_builder.clean_legs(legs), syria_today() + timedelta(days=7))
        out = []
        for leg in dated:
            items = trip_agents.candidates(db, leg, 2, None)
            out.append(max(items, key=lambda x: (trip_agents.price_of(leg, x), x["id"])))
        return out, [trip_agents.price_of(leg, x) for leg, x in zip(dated, out, strict=True)]


@pytest.mark.parametrize("words", ["Make it cheaper", "cheaper please", "أرخص", "خليها أرخص", "moins cher", "bitte günstiger"])
def test_cheaper_is_done_by_the_rules_from_what_was_chosen(client, homes, words):
    items, prices = dearest(client, LEGS)
    picks, events = run(client, legs=LEGS, change=words, keep=[x["id"] for x in items], total=sum(prices))
    assert sum(p["price"] for p in picks.values()) < sum(prices)
    assert sum(picks[i]["item"]["id"] == items[i]["id"] for i in picks) >= 1, "only what has to change does"
    assert events[-1] == {"type": "done"}


@pytest.mark.parametrize("words, left", [("no guide", ["ride", "stay"]), ("without the ride", ["stay", "guide"]), ("بدون مرشد", ["ride", "stay"]),
                                         ("sans guide", ["ride", "stay"]), ("ohne Fahrt", ["stay", "guide"])])
def test_leaving_a_step_out_keeps_the_others_as_chosen(client, homes, words, left):
    items, _ = dearest(client, LEGS)
    picks, events = run(client, legs=LEGS, change=words, keep=[x["id"] for x in items])
    planned = next(e for e in events if e["type"] == "planner" and e["status"] == "done")
    assert [leg["kind"] for leg in planned["legs"]] == left
    by_kind = {leg["kind"]: items[i]["id"] for i, leg in enumerate(LEGS)}
    assert [picks[i]["item"]["id"] for i in range(len(left))] == [by_kind[k] for k in left]


def test_other_changes_are_read_by_the_model_and_unchanged_steps_keep_their_choice(client, homes, monkeypatch):
    items, _ = dearest(client, LEGS)
    monkeypatch.setattr(trip_agents, "has_credentials", lambda: True)
    monkeypatch.setattr(trip_agents, "ask_change", lambda legs, text: {"legs": [*legs, {"kind": "event", "city": "damascus"}]})
    monkeypatch.setattr(trip_agents, "ask_pick", lambda kind, wishes, options, lang: {"id": options[0]["id"], "reason": "x"})
    picks, events = run(client, legs=LEGS, change="add a concert", keep=[x["id"] for x in items])
    planned = next(e for e in events if e["type"] == "planner" and e["status"] == "done")
    assert [leg["kind"] for leg in planned["legs"]] == ["ride", "stay", "guide", "event"]
    assert [picks[i]["item"]["id"] for i in range(3)] == [x["id"] for x in items]


def test_a_change_that_cannot_be_read_says_so_and_health_words_are_never_sent(client, monkeypatch):
    assert run(client, legs=LEGS, change="add a concert")[1][-1] == {"type": "error", "code": "ai_unavailable"}
    monkeypatch.setattr(trip_agents, "has_credentials", lambda: True)
    assert run(client, legs=LEGS, change="add a dentist visit for my toothache")[1] == [{"type": "route", "to": "medical"}]
    monkeypatch.setattr(trip_agents, "ask_change", lambda legs, text: {"legs": []})
    assert run(client, legs=LEGS, change="something odd")[1][-1] == {"type": "error", "code": "trip_not_understood"}


def test_a_choice_that_is_gone_is_replaced(client):
    picks, events = run(client, legs=LEGS, keep=["gone", None, "also-gone"])
    assert sorted(picks) == [0, 1, 2] and events[-1] == {"type": "done"}
