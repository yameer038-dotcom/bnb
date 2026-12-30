"""The medical trip agents (app/features/medical_agents.py): they find and compare, and never say which treatment someone needs."""

import json
from datetime import timedelta
from pathlib import Path

import pytest

from app import gemini
from app.clock import syria_today
from app.features import medical_agents


def later(days: int = 40) -> str:
    return (syria_today() + timedelta(days=days)).isoformat()


@pytest.fixture(autouse=True)
def no_real_model(monkeypatch):
    gemini.reset_failure()
    monkeypatch.setattr(medical_agents, "has_credentials", lambda: False)

    def refuse(*args, **kwargs):
        raise AssertionError("a test reached the real model")

    monkeypatch.setattr(medical_agents, "ask_reader", refuse)
    monkeypatch.delenv("MEDICAL_AI", raising=False)


@pytest.fixture
def homes(client):
    from app.db import SessionLocal
    from app.load_demo_places import add_demo_places

    with SessionLocal() as db:
        add_demo_places(db)


def run(client, **body):
    response = client.post("/api/medical/agents/plan", json=body)
    assert response.status_code == 200, response.text
    return [json.loads(part[6:]) for part in response.text.split("\n\n") if part]


def last(events, kind):
    return [e for e in events if e["type"] == kind][-1]


def test_the_page_has_the_same_treatment_words():
    page = Path(__file__).parents[2] / "frontend/src/treatmentWords.json"
    assert json.loads(page.read_text(encoding="utf-8")) == medical_agents.WORDS
    assert set(medical_agents.WORDS) == set(medical_agents.PROCEDURES)


def test_words_are_read_without_the_ai():
    read = medical_agents.read("Veneers in Damascus for 2 people, under $1,500")
    assert read == {"procedure": "dental_veneers", "city": "damascus", "start": None, "guests": 2, "budget": 1500}
    assert medical_agents.read("زراعة الأسنان بحلب أقل من 1500 دولار")["procedure"] == "dental_implants"
    assert medical_agents.read("زراعة الشعر بالشام")["city"] == "damascus"
    assert medical_agents.read("قشور أسنان بدمشق لشخصين بأقل من 1500 دولار")["guests"] == 2
    for words, key in {"hair implants": "hair_transplant", "implants": "dental_implants", "LASIK in Aleppo": "lasik", "greffe de cheveux": "hair_transplant",
                       "Zahnimplantate": "dental_implants", "تبييض الأسنان": "teeth_whitening", "health check-up": "health_checkup"}.items():
        assert medical_agents.named_treatment(words) == key, words


@pytest.mark.parametrize("words", ["my tooth hurts, what do I need?", "which treatment is best for me", "dentist in Damascus", "I am losing my hair", "ضرسي عم يوجعني"])
def test_a_complaint_never_becomes_a_treatment(client, words):
    events = run(client, message=words)
    assert events[-1]["type"] == "error" and events[-1]["code"] == "treatment_needed"
    assert not [e for e in events if e["type"] == "clinic"]


@pytest.mark.parametrize("words", [
    "I don't want veneers; my tooth hurts, what do I need?", "I don’t want veneers", "not veneers", "do I need implants?", "should I get lasik",
    "veneers or implants in Damascus", "teeth without implants", "instead of implants, something cheaper",
    "je ne veux pas de facettes", "ai-je besoin d'implants dentaires ?", "ich will keine Implantate", "brauche ich Zahnkronen?",
    "ما بدي زراعة أسنان", "لا أريد قشور", "ضرسي عم يوجعني، لازمني زراعة أسنان؟", "بدون زراعة شعر",
])
def test_a_refused_or_doubtful_treatment_is_for_the_person_to_pick(client, words):
    assert medical_agents.named_treatment(words) is None
    assert run(client, message=words)[-1]["code"] == "treatment_needed"
    # picked on the page, with the same words: planned
    assert last(run(client, message=words, procedure="dental_veneers", start=later()), "done")["trip"]["procedure"] == "dental_veneers"


@pytest.mark.parametrize("words, key", [
    ("veneers in Damascus, no more than $1,500", "dental_veneers"), ("dental implants, not too expensive", "dental_implants"),
    ("lasik in Aleppo no later than May", "lasik"), ("facettes à Damas, pas trop cher", "dental_veneers"),
    ("Zahnimplantate, nicht mehr als 2000 Dollar", "dental_implants"), ("زراعة أسنان بالشام، ما يتجاوز 2000 دولار", "dental_implants"),
    ("hair implants", "hair_transplant"), ("crowns and veneers", "dental_veneers"), ("greffe de cheveux à Alep", "hair_transplant"),
])
def test_a_limit_on_the_price_or_the_date_is_not_a_refusal(words, key):
    assert medical_agents.named_treatment(words) == key


def test_what_patients_write_stays_here_unless_it_is_switched_on(client, monkeypatch):
    sent = []
    monkeypatch.setattr(medical_agents, "has_credentials", lambda: True)
    monkeypatch.setattr(medical_agents, "ask_reader", lambda text: sent.append(text) or {})
    words = "veneers with my sister early next spring, I take blood thinners"
    for value in (None, "0", ""):
        if value is not None:
            monkeypatch.setenv("MEDICAL_AI", value)
        assert last(run(client, message=words), "planner")["procedure"] == "dental_veneers"
    assert sent == []
    monkeypatch.setenv("MEDICAL_AI", "1")
    run(client, message=words)
    assert sent == [words]


def test_the_model_never_says_the_treatment_and_bad_answers_are_dropped(client, monkeypatch):
    assert "procedure" not in medical_agents.READ_SCHEMA["properties"]
    monkeypatch.setenv("MEDICAL_AI", "1")
    monkeypatch.setattr(medical_agents, "has_credentials", lambda: True)
    answer = {"procedure": "lasik", "city": "atlantis", "start_date": "2001-01-01", "people": 900, "budget_usd": -5}
    monkeypatch.setattr(medical_agents, "ask_reader", lambda text: answer)
    events = run(client, message="something with my heart please")
    assert events[-1]["code"] == "treatment_needed"
    assert events[-1]["asked"] == {"procedure": None, "city": None, "start": None, "guests": None, "budget": None}


def test_the_model_fills_only_what_the_rules_left_open(client, monkeypatch):
    monkeypatch.setenv("MEDICAL_AI", "1")
    monkeypatch.setattr(medical_agents, "has_credentials", lambda: True)
    monkeypatch.setattr(medical_agents, "ask_reader", lambda text: {"procedure": "lasik", "city": "aleppo", "start_date": later(), "people": 2, "budget_usd": None})
    planned = last(run(client, message="veneers in Damascus with my sister early next spring"), "planner")
    assert (planned["procedure"], planned["city"], planned["start"], planned["guests"]) == ("dental_veneers", "damascus", later(), 2)
    # enough was said in a few words: the model is not asked
    monkeypatch.setattr(medical_agents, "ask_reader", lambda text: pytest.fail("asked"))
    assert last(run(client, message="veneers damascus"), "planner")["procedure"] == "dental_veneers"


def test_the_trip_is_the_planners_own_with_its_prices_and_nothing_is_saved(client):
    from app.db import SessionLocal
    from app.features.medical_trips import MedicalTrip
    from app.models import BookingRecord

    events = run(client, message="veneers in Damascus for 2 people", start=later(), budget=5000)
    clinic, trip = last(events, "clinic"), last(events, "done")["trip"]
    assert clinic["clinic"]["id"] == "clinic-demo-1" and clinic["why"] == "only_in_city" and clinic["compared"] == 1
    params = {k: v for k, v in trip.items() if k != "budget"}
    real = client.get("/api/medical/plan", params=params).json()
    budget = last(events, "budget")
    assert budget["total"] == real["cost"]["total"] and budget["left"] == round(5000 - real["cost"]["total"], 2) and budget["over"] == 0
    first = real["schedule"][0]["date"]
    assert [real["schedule"][i]["kind"] for i in clinic["visits"]] == ["visit"] * 3, first  # the days it says are the days of the plan
    rides = last(events, "rides")
    assert rides["airport_price"] == real["cost"]["arrival"] + real["cost"]["departure"] and rides["clinic_price"] == real["cost"]["shuttle"]
    assert last(events, "stay")["stay"]["distance_km"] == min(p["distance_km"] for p in real["stays"])
    with SessionLocal() as db:
        assert db.query(MedicalTrip).count() == 0 and db.query(BookingRecord).count() == 0


def test_the_clinic_is_chosen_by_place_and_price_only(client):
    assert last(run(client, message="dental implants", start=later()), "clinic")["why"] == "cheapest"
    chosen = last(run(client, message="dental implants in Damascus", start=later()), "clinic")
    assert chosen["clinic"]["city"] == "damascus" and chosen["why"] == "only_in_city"
    away = last(run(client, message="hair transplant in Aleppo", start=later()), "clinic")
    assert away["why"] == "elsewhere" and away["clinic"]["city"] == "damascus"
    mine = last(run(client, procedure="lasik", clinic_id="clinic-demo-2", start=later()), "clinic")
    assert mine["why"] == "yours" and mine["clinic"]["id"] == "clinic-demo-2"


def test_over_the_budget_a_cheaper_stay_is_taken_and_said(client, homes):
    ask = {"procedure": "dental_veneers", "city": "damascus", "start": later(), "guests": 2}
    free = last(run(client, **ask), "budget")
    assert free["swap"] is None and free["budget"] is None
    near = client.get("/api/medical/plan", params={**{k: v for k, v in last(run(client, **ask), "done")["trip"].items() if k != "budget"}, "stay_id": ""}).json()
    cheap = client.get("/api/medical/plan", params={"clinic_id": "clinic-demo-1", "procedure": "dental_veneers", "start": later(), "guests": 2,
                                                    "airport": "damascus", "prefer": "price"}).json()
    totals = [p["stay_total"] for p in cheap["stays"]]
    assert totals == sorted(totals) and totals[0] <= min(p["stay_total"] for p in near["stays"])
    events = run(client, **ask, budget=1)
    budget = last(events, "budget")
    assert budget["over"] == round(budget["total"] - 1, 2) and budget["total"] == cheap["cost"]["total"]
    if cheap["cost"]["total"] < near["cost"]["total"]:
        assert budget["swap"]["saved"] == round(near["cost"]["total"] - cheap["cost"]["total"], 2)
        assert last(events, "done")["trip"]["stay_id"] == cheap["stays"][0]["id"]


def test_no_free_stay_is_said_and_stays_missing(client):
    events = run(client, procedure="dental_veneers", city="damascus", start=later(), guests=30)
    assert last(events, "stay")["status"] == "nothing"
    assert "stay" in last(events, "budget")["missing"] and last(events, "done")["trip"]["stay_id"] == ""


def test_bad_requests_and_the_limit(client):
    assert client.post("/api/medical/agents/plan", json={}).status_code == 422
    assert client.post("/api/medical/agents/plan", json={"message": "lasik", "start": "2020-01-01"}).json()["detail"] == "past_date"
    codes = [client.post("/api/medical/agents/plan", json={"message": "dentist"}).status_code for _ in range(medical_agents.PER_IP_HOUR + 1)]
    assert codes[-1] == 429
