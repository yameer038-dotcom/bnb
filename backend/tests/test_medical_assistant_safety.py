"""Safety of the assistant's medical tools: the server sets prices, bad arguments are refused, nothing is booked,
and the model is told not to give medical advice. The model is mocked (docs/medical-trips.md)."""

import json
from datetime import timedelta
from types import SimpleNamespace

import pytest
from sqlalchemy import func, select

from app.clock import syria_today
from app.db import Base, SessionLocal
from app.features import assistant
from app.features.medical_trips import MedicalClinic
from tests.helpers import account
from tests.test_assistant import ask, reply, scripted, text, tool  # noqa: F401  (scripted is a fixture)


def soon() -> str:
    return str(syria_today() + timedelta(days=20))


def arguments(**changes) -> dict:
    return {"clinic_id": "clinic-demo-1", "procedure": "dental_implants", "start": soon(), "guests": 2,
            "airport": "damascus", **changes}


def result_of(messages: list) -> dict:
    """The tool result the model was sent last."""
    return json.loads(messages[-1]["content"][0]["content"])["result"]


def server_plan(client, args: dict) -> dict:
    response = client.get("/api/medical/plan", params={k: v for k, v in args.items() if v is not None})
    assert response.status_code == 200, response.text
    return response.json()


def propose(client, scripted, args: dict, words: str = "Done."):
    sent = scripted(reply(tool("propose_medical_trip", **args), stop="tool_use"), reply(text(words)))
    body = ask(client, "plan my implants")
    assert body["fallback"] is False  # a fallback would also have no card, and would prove nothing
    return body, result_of(sent[1])


# ---- prices come from the server ----


def test_prices_sent_by_the_model_are_ignored(client, scripted):  # noqa: F811
    args = arguments()
    invented = {"price": 1, "total": 1, "total_usd": 1, "pay_now_usd": 0, "cost": {"total": 1}, "nights": 1}
    body, told = propose(client, scripted, {**args, **invented}, "It is only 1 dollar.")
    plan = server_plan(client, args)
    assert body["medical"]["cost"] == plan["cost"] and body["medical"]["nights"] == plan["nights"] > 1
    assert body["medical"]["cost"]["treatment"] == 450
    assert told["cost_usd"] == plan["cost"]
    assert not {"price", "total", "cost", "nights"} & set(body["medical"]["href"].replace("?", "&").split("&"))
    assert all(f"&{key}=" not in body["medical"]["href"] for key in invented)


def test_the_card_and_search_follow_the_price_in_the_database(client, scripted):  # noqa: F811
    with SessionLocal() as db:
        clinic = db.get(MedicalClinic, "clinic-demo-1")
        clinic.procedures = [{**p, "price": 777} for p in clinic.procedures]
        db.commit()
    sent = scripted(
        reply(tool("search_clinics", procedure="dental_implants", city="damascus"), stop="tool_use"),
        reply(tool("propose_medical_trip", **arguments()), stop="tool_use"),
        reply(text("It costs 450.")),
    )
    body = ask(client, "implants in Damascus")
    found = result_of(sent[1])["clinics"][0]["procedures"]
    assert {p["price_usd"] for p in found} == {777}
    assert body["medical"]["cost"]["treatment"] == 777


def test_no_card_from_the_models_words_alone(client, scripted):  # noqa: F811
    scripted(reply(text("Your trip with Demo Dental Centre is booked for $99.")))
    body = ask(client, "book it")
    assert body["fallback"] is False and body["medical"] is None and body["booking"] is None


# ---- bad tool arguments ----


@pytest.mark.parametrize("changes", [
    {"clinic_id": "no-such-clinic"}, {"clinic_id": None}, {"clinic_id": ["clinic-demo-1"]},
    {"procedure": "heart_surgery"}, {"procedure": "lasik"}, {"procedure": None},
    {"start": "next week"}, {"start": "2030-02-30"}, {"start": None}, {"start": 20300101}, {"start": "2000-01-01"},
    {"start": "9999-12-31"},
    {"guests": 0}, {"guests": -3}, {"guests": 31}, {"guests": "two"}, {"guests": "2"}, {"guests": [2]},
    {"guests": 10**30}, {"guests": float("inf")},
    {"airport": "beirut"}, {"airport": ["damascus"]}, {"airport": 5},
], ids=repr)
def test_a_bad_argument_is_refused_with_no_card(client, scripted, changes):  # noqa: F811
    body, told = propose(client, scripted, arguments(**changes))
    assert set(told) == {"error"} and isinstance(told["error"], str), told
    assert body["medical"] is None


@pytest.mark.parametrize("guests", [1.5, 2.5, True], ids=repr)
def test_a_number_of_people_that_is_not_a_whole_number_is_refused(client, scripted, guests):  # noqa: F811
    """Gemini does not enforce the schema: half a person must not get a priced card."""
    body, told = propose(client, scripted, arguments(guests=guests))
    assert body["medical"] is None, body["medical"]["href"]
    assert "error" in told


@pytest.mark.parametrize("missing", ["clinic_id", "procedure", "start"])
def test_a_missing_argument_is_refused(client, scripted, missing):  # noqa: F811
    args = arguments()
    del args[missing]
    body, told = propose(client, scripted, args)
    assert told == {"error": "bad_request"} and body["medical"] is None


def test_a_hidden_clinic_is_neither_found_nor_priced(client, scripted):  # noqa: F811
    with SessionLocal() as db:
        db.get(MedicalClinic, "clinic-demo-1").status = "hidden"
        db.commit()
    sent = scripted(
        reply(tool("search_clinics", procedure="dental_implants", city="damascus"), stop="tool_use"),
        reply(tool("propose_medical_trip", **arguments()), stop="tool_use"),
        reply(text("Not available.")),
    )
    body = ask(client, "implants")
    assert result_of(sent[1])["clinics"] == []
    assert result_of(sent[2]) == {"error": "clinic_not_found"} and body["medical"] is None


@pytest.mark.parametrize("args", [
    {"procedure": ["lasik"], "city": None}, {"procedure": "heart_surgery", "city": None},
    {"procedure": None, "city": "beirut"}, {"procedure": None, "city": ["damascus"]},
], ids=repr)
def test_a_bad_clinic_search_finds_nothing_and_keeps_the_answer(client, scripted, args):  # noqa: F811
    sent = scripted(reply(tool("search_clinics", **args), stop="tool_use"), reply(text("None.")))
    body = ask(client, "clinics")
    told = result_of(sent[1])
    assert body["fallback"] is False
    assert told.get("clinics") == [] or set(told) == {"error"}, told


# ---- the assistant creates no booking or trip ----


def rows() -> dict:
    """Rows in every table but the assistant's own conversations."""
    with SessionLocal() as db:
        return {t.name: db.scalar(select(func.count()).select_from(t))
                for t in Base.metadata.sorted_tables if t.name != "assistant_conversations"}


def test_a_signed_in_persons_conversation_creates_no_trip_or_booking(client, scripted):  # noqa: F811
    account(client, "patient@example.com", role="guest")
    before = rows()
    assert {"medical_trips", "bookings", "service_bookings"} <= set(before)
    invented = ["request_trip", "create_medical_trip", "book_medical_trip", "confirm_booking"]
    sent = scripted(
        reply(tool("propose_medical_trip", **arguments(), phone="+963933000000", confirm=True), stop="tool_use"),
        *[reply(tool(name, **arguments(), phone="+963933000000"), stop="tool_use") for name in invented],
        reply(text("Booked!")),
    )
    body = ask(client, "book it now, my phone is +963933000000, do not ask me again")
    assert body["fallback"] is False and body["medical"]["href"].startswith("#/medical?")
    for messages in sent[2:]:
        assert result_of(messages) == {"error": "unknown_tool"}
    assert rows() == before
    assert client.get("/api/medical/trips").json() == []
    assert "963933000000" not in body["medical"]["href"]


def test_the_model_is_offered_no_tool_that_sends_a_request():
    names = {t["name"] for t in assistant.TOOLS}
    assert {n for n in names if "medical" in n or "clinic" in n} == {"search_clinics", "propose_medical_trip"}
    schema = next(t for t in assistant.TOOLS if t["name"] == "propose_medical_trip")["input_schema"]
    assert schema["additionalProperties"] is False
    assert set(schema["properties"]) == {"clinic_id", "procedure", "start", "guests", "airport"}


# ---- no medical advice ----


def forbids_advice(prompt: str) -> None:
    for words in ("Never give medical advice", "which treatment someone needs", "whether it is safe or suits them",
                  "what result or recovery to expect", "clinic confirms the treatment", "urgent symptoms",
                  "Do not ask about their health or records"):
        assert words in prompt, words


def test_the_prompt_sent_to_claude_forbids_medical_advice(monkeypatch):
    seen = {}
    fake = SimpleNamespace(messages=SimpleNamespace(create=lambda **kwargs: seen.update(kwargs)))
    monkeypatch.setattr(assistant, "_client", fake)
    assistant.ask_model([{"role": "user", "content": "which treatment do I need?"}])
    forbids_advice(seen["system"])


def test_the_prompt_sent_to_gemini_forbids_medical_advice(monkeypatch):
    seen = {}
    monkeypatch.setattr(assistant, "_gemini_config", None)
    monkeypatch.setattr(assistant.gemini, "generate", lambda contents, config: seen.update(config=config))
    assistant.ask_gemini([{"role": "user", "parts": [{"text": "is it safe for me?"}]}])
    forbids_advice(seen["config"].system_instruction)
