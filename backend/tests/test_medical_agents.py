"""The medical trip agents (app/features/medical_agents.py): they find and compare, and never say which treatment someone needs."""

import json
from datetime import date, timedelta
from pathlib import Path

import pytest

from app import gemini
from app.clock import syria_today
from app.features import medical_agents
from tests.helpers import account
from app.features.said_dates import said_day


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
    assert read == ({"procedure": "dental_veneers", "city": "damascus", "start": None, "guests": 2, "budget": 1500}, [])
    assert medical_agents.read("زراعة الأسنان بحلب أقل من 1500 دولار")[0]["procedure"] == "dental_implants"
    assert medical_agents.read("زراعة الشعر بالشام")[0]["city"] == "damascus"
    assert medical_agents.read("قشور أسنان بدمشق لشخصين بأقل من 1500 دولار")[0]["guests"] == 2
    for words, key in {"hair implants": "hair_transplant", "teeth implants": "dental_implants", "LASIK in Aleppo": "lasik", "greffe de cheveux": "hair_transplant",
                       "Zahnimplantate": "dental_implants", "تبييض الأسنان": "teeth_whitening", "health check-up": "health_checkup"}.items():
        assert medical_agents.named_treatment(words) == key, words


@pytest.mark.parametrize("words", ["which treatment is best for me", "I am losing my hair", "my eyes are tired, what do I need?", "is lasik suitable"])
def test_a_complaint_never_becomes_a_treatment(client, words):
    events = run(client, message=words)
    assert events[-1]["type"] == "error" and events[-1]["code"] == "treatment_needed"
    assert not [e for e in events if e["type"] == "clinic"]


@pytest.mark.parametrize("words, mentioned", [
    ("my tooth hurts, what do I need?", []), ("dentist in Damascus", []), ("ضرسي عم يوجعني", []),
    ("سحب عصب لسني وتركيب جسر و تقويم لابني", ["root_canal", "bridge", "braces"]), ("a root canal and a bridge for my teeth", ["root_canal", "bridge"]),
    ("I don't want veneers, my tooth hurts", ["veneers"]), ("veneers or implants for my teeth", ["implants", "veneers"]), ("braces for my daughter's teeth", ["braces"]),
])
def test_anything_unclear_about_teeth_becomes_an_examination_never_a_treatment(client, words, mentioned):
    events = run(client, message=words, start=later())
    planned = last(events, "planner")
    assert (planned["procedure"], planned["exam"], planned["mentioned"]) == ("dental_exam", True, mentioned)
    assert events[-1]["type"] == "done" and events[-1]["trip"]["procedure"] == "dental_exam"


def test_pain_is_said_and_a_child_brings_a_parent(client):
    planned = last(run(client, message="سني بيوجعني، وتقويم لابني", start=later()), "planner")
    assert planned["urgent"] and planned["child"] and planned["guests"] == 2
    assert last(run(client, message="veneers in Damascus", start=later()), "planner")["exam"] is False
    assert medical_agents.about_teeth("بعد كم سنين بدي زور الشام")["teeth"] is False


def test_what_was_mentioned_reaches_the_request(client):
    account(client, "patient@example.com", role="guest")
    trip = run(client, message="root canal and bridge for my tooth", start=later())[-1]["trip"]
    body = {k: trip[k] for k in ("clinic_id", "procedure", "start", "guests", "airport")}
    made = client.post("/api/medical/trips", json={**body, "phone": "+963944123456", "asked": trip["asked"].split(",")})
    assert made.status_code == 201, made.text
    from app.db import SessionLocal
    from app.features.medical_trips import MedicalTrip

    with SessionLocal() as db:
        assert db.query(MedicalTrip).one().package["asked"] == ["bridge", "root_canal"]
    assert client.post("/api/medical/trips", json={**body, "phone": "+963944123456", "asked": ["anything"]}).status_code == 422


@pytest.mark.parametrize("words", [
    "I don't want veneers; my tooth hurts, what do I need?", "I don’t want veneers", "not veneers", "do I need implants?", "should I get lasik",
    "veneers or implants in Damascus", "teeth without implants", "instead of implants, something cheaper",
    "je ne veux pas de facettes", "ai-je besoin d'implants dentaires ?", "ich will keine Implantate", "brauche ich Zahnkronen?",
    "LASIK. Is it safe for me?", "veneers? no", "veneers, not sure", "implants for teeth, I don't want it", "I want a hotel but not veneers",
    "Is LASIK safe for me?", "I'm wondering whether to get LASIK", "is lasik suitable", "how risky is lasik", "maybe veneers", "كم سعر الليزك؟", "هل الليزك آمن",
    "I want breast implants", "implants", "skin whitening in Damascus", "ma femme hésite pour le lasik",
    "ما بدي زراعة أسنان", "لا أريد قشور", "ضرسي عم يوجعني، لازمني زراعة أسنان؟", "بدون زراعة شعر",
])
def test_a_refused_or_doubtful_treatment_is_for_the_person_to_pick(client, words):
    assert medical_agents.named_treatment(words) is None
    out = run(client, message=words, start=later())
    assert out[-1].get("code") == "treatment_needed" or out[-1]["trip"]["procedure"] == "dental_exam"
    # picked on the page, with the same words: planned
    assert last(run(client, message=words, procedure="dental_veneers", start=later()), "done")["trip"]["procedure"] == "dental_veneers"


@pytest.mark.parametrize("words, key", [
    ("veneers in Damascus, no more than $1,500", "dental_veneers"), ("dental implants, not too expensive", "dental_implants"),
    ("lasik in Aleppo no later than May", "lasik"), ("facettes à Damas, pas trop cher", "dental_veneers"),
    ("Zahnimplantate, nicht mehr als 2000 Dollar", "dental_implants"), ("زراعة أسنان بالشام، ما يتجاوز 2000 دولار", "dental_implants"),
    ("I want veneers. I don't need a hotel.", "dental_veneers"), ("veneers in Damascus without a hotel", "dental_veneers"), ("lasik, no ride needed", "lasik"),
    ("I want lasik. Is there a hotel nearby?", "lasik"), ("بدي زراعة أسنان بس ما بدي فندق", "dental_implants"), ("des facettes, sans logement", "dental_veneers"),
    ("hair implants", "hair_transplant"), ("crowns and veneers", "dental_veneers"), ("greffe de cheveux à Alep", "hair_transplant"),
])
def test_a_limit_on_the_price_or_the_date_is_not_a_refusal(words, key):
    assert medical_agents.named_treatment(words) == key


def test_what_patients_write_stays_here_unless_it_is_switched_on(client, monkeypatch):
    sent = []
    monkeypatch.setattr(medical_agents, "has_credentials", lambda: True)
    monkeypatch.setattr(medical_agents, "ask_reader", lambda text: sent.append(text) or {})
    words = "veneers with my sister in two weeks, I take blood thinners"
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


NEW_YEAR = date(2026, 12, 30)


@pytest.mark.parametrize("words, day", [
    ("LASIK in Aleppo tomorrow", (2026, 12, 31)), ("the day after tomorrow", (2027, 1, 1)), ("in two weeks", (2027, 1, 13)), ("in 10 days", (2027, 1, 9)),
    ("in a month", (2027, 1, 30)), ("12 March", (2027, 3, 12)), ("March 12th, 2028", (2028, 3, 12)), ("on the 3rd of may", (2027, 5, 3)), ("le 3 mai", (2027, 5, 3)),
    ("am 3. März", (2027, 3, 3)), ("dans trois semaines", (2027, 1, 20)), ("übermorgen", (2027, 1, 1)), ("بكرة", (2026, 12, 31)), ("بعد بكرا", (2027, 1, 1)),
    ("بعد أسبوعين", (2027, 1, 13)), ("بعد ٣ أيام", (2027, 1, 2)), ("٣ آذار", (2027, 3, 3)), ("15 نيسان 2027", (2027, 4, 15)), ("31 december", (2026, 12, 31)),
    ("29 February", (2028, 2, 29)), ("from 2027-04-05", (2027, 4, 5)),
])
def test_a_day_said_in_words(words, day):
    assert said_day(words, NEW_YEAR) == (date(*day), False)


@pytest.mark.parametrize("words", ["next spring", "in May", "on Friday", "3/4", "the first week of April", "30 February", "between March 12 and March 15", "12-15 March", "from 12 to 15 March", "March 12 to 15", "3 or 4 May",
                                   "2027-03-12 or 2027-04-01", "tomorrow or on Friday", "بين 12 و 15 آذار", "2026-13-40", "nächste Woche", "la semaine prochaine",
                                   "الأسبوع الجاي", "بالصيف الجاي", "next week"])
def test_a_time_that_is_not_one_day_is_unclear(words):
    assert said_day(words, NEW_YEAR) == (None, True)


@pytest.mark.parametrize("words", ["veneers for 2 people under $1,500", "I may want veneers", "dental implants for 4 teeth in Aleppo", "زراعة أسنان بالشام لشخصين", "laser eye surgery, 3 nights"])
def test_no_time_was_said(words):
    assert said_day(words, NEW_YEAR) == (None, False)


def test_a_time_or_an_amount_that_cannot_be_used_is_asked_about_never_replaced(client, monkeypatch):
    tomorrow = (syria_today() + timedelta(days=1)).isoformat()
    assert last(run(client, message="LASIK in Aleppo tomorrow"), "planner")["start"] == tomorrow
    for words, code in {"veneers in Damascus next spring": "date_needed", "veneers in Damascus under 2,000 euros": "dollars_needed",
                        "قشور أسنان بأقل من مليون ليرة": "dollars_needed"}.items():
        events = run(client, message=words)
        assert events[-1]["code"] == code and not [e for e in events if e["type"] == "clinic"]
    # set on the page: planned
    assert last(run(client, message="veneers in Damascus next spring", start=later()), "planner")["start"] == later()
    assert last(run(client, message="veneers under 2,000 euros", budget=2200), "budget")["budget"] == 2200
    assert medical_agents.read("veneers, $1,500 (1,400 euros)")[0]["budget"] == 1500
    # a model that is switched on may read the day, but never turns euros into dollars
    monkeypatch.setenv("MEDICAL_AI", "1")
    monkeypatch.setattr(medical_agents, "has_credentials", lambda: True)
    monkeypatch.setattr(medical_agents, "ask_reader", lambda text: {"start_date": later(), "budget_usd": 2000})
    assert last(run(client, message="veneers next spring"), "planner")["start"] == later()
    assert run(client, message="veneers under 2,000 euros")[-1]["code"] == "dollars_needed"


def test_only_people_are_counted_as_travellers():
    people = {"dental implants for 4 teeth": None, "implants for my 4 teeth, 2 people": 2, "family of 4, lasik": 4, "we are 3, lasik": 3, "lasik for 3 adults": 3,
              "ليزك لشخصين": 2, "نحنا 3 ليزك": 3, "veneers for 2": None}
    assert {words: medical_agents.read(words)[0]["guests"] for words in people} == people


def test_a_chosen_clinic_that_is_gone_is_not_replaced_in_silence(client):
    for clinic in ("no-such-clinic", next(c["id"] for c in client.get("/api/medical/clinics").json() if "hair_transplant" not in [p["key"] for p in c["procedures"]])):
        events = run(client, procedure="hair_transplant", clinic_id=clinic, start=later())
        assert events[-1]["code"] == "clinic_gone" and last(events, "clinic")["status"] == "nothing"


def test_what_was_read_can_be_sent_again(client):
    planned = last(run(client, message="veneers under $90,000", start=later()), "planner")
    assert planned["budget"] == 90_000
    assert run(client, procedure=planned["procedure"], budget=planned["budget"], start=later())[-1]["type"] == "done"
    events = run(client, message="veneers for 100 people", start=later())
    assert events[-1]["code"] == "too_many_guests" and last(events, "planner")["status"] == "working"
