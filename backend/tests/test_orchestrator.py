"""The orchestrator's first rule: words about health go to the medical agents, and never to an AI service from here."""

import json

import pytest

from app import gemini
from app.features import trip_agents, trip_builder
from app.features.medical_agents import is_medical

MEDICAL = ["veneers in Damascus for 2 people", "my tooth hurts, what do I need?", "I want breast implants", "LASIK in Aleppo then 3 days by the sea",
           "I need a doctor in Homs", "hair transplant and a concert", "زراعة أسنان بالشام", "ضرسي عم يوجعني", "je cherche un dentiste à Damas",
           "Ich brauche eine Zahnbehandlung", "surgery for my knee"]
TRAVEL = ["3 nights in Tartus by the sea", "a concert in Damascus and a guide in Palmyra", "drive me from Damascus airport to Aleppo",
          "رحلة عائلية على البحر ٤ ليالي", "a painting workshop", "we want a quiet farm near Hama", "une semaine à Lattaquié", "eye-catching old houses"]


@pytest.fixture(autouse=True)
def no_real_model(monkeypatch):
    gemini.reset_failure()
    monkeypatch.setattr(trip_agents, "has_credentials", lambda: True)

    def refuse(*args, **kwargs):
        raise AssertionError("health words reached the model")

    monkeypatch.setattr(trip_agents, "ask_pick", refuse)
    monkeypatch.setattr(trip_builder, "ask_model", refuse)
    monkeypatch.setattr(trip_agents, "suggest_trip", refuse)


@pytest.mark.parametrize("words", MEDICAL)
def test_medical_words_are_recognised(words):
    assert is_medical(words)


@pytest.mark.parametrize("words", TRAVEL)
def test_ordinary_trips_are_not_medical(words):
    assert not is_medical(words)


@pytest.mark.parametrize("words", MEDICAL[:4])
def test_the_planner_hands_over_and_asks_no_model(client, words):
    response = client.post("/api/trip-agents/plan", json={"message": words})
    events = [json.loads(p[6:]) for p in response.text.split("\n\n") if p]
    assert events == [{"type": "route", "to": "medical"}]
    parsed = client.post("/api/trip-builder/parse", json={"message": words})
    assert (parsed.status_code, parsed.json()["detail"]) == (422, "medical_request")


def test_steps_given_by_hand_are_planned_but_health_words_beside_them_are_not_sent(client):
    response = client.post("/api/trip-agents/plan", json={"message": "quiet, I have a toothache after my implants", "legs": [{"kind": "stay", "city": "hama", "nights": 2}]})
    events = [json.loads(p[6:]) for p in response.text.split("\n\n") if p]
    assert events[-1] == {"type": "done"}
