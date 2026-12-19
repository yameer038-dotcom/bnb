import json
from datetime import timedelta
from types import SimpleNamespace

import pytest

from app.clock import syria_today
from app.features import assistant


class Block(SimpleNamespace):
    def to_dict(self):
        return dict(self.__dict__)


def text(t):
    return Block(type="text", text=t)


def tool(name, **args):
    tool.n = getattr(tool, "n", 0) + 1
    return Block(type="tool_use", id=f"toolu_{tool.n}", name=name, input=args)


def reply(*blocks, stop="end_turn"):
    return SimpleNamespace(stop_reason=stop, content=list(blocks))


@pytest.fixture
def scripted(monkeypatch):
    """Replace Claude with a list of scripted responses; records what it was sent."""
    monkeypatch.setattr(assistant, "available", lambda: True)
    monkeypatch.setattr(assistant, "_allowed_today", lambda: True)
    monkeypatch.setattr(assistant.gemini, "provider", lambda: "anthropic")
    sent = []

    def use(*responses):
        queue = list(responses)

        def ask(messages):
            sent.append(json.loads(json.dumps(messages, default=str)))
            return queue.pop(0)

        monkeypatch.setattr(assistant, "ask_model", ask)
        return sent

    return use


def ask(client, message, conversation_id=None, lang="en"):
    response = client.post("/api/assistant", json={"message": message, "conversation_id": conversation_id, "lang": lang})
    assert response.status_code == 200, response.text
    return response.json()


def test_search_and_show_places(client, scripted):
    search = tool("search_stays", city="latakia", type="chalet", guests=None, max_price_usd=None, min_bedrooms=None, amenities=[],
                  families_only=False, power_all_day=False, day_use=False, kind="night", check_in=None, check_out=None)
    sent = scripted(
        reply(search, stop="tool_use"),
        reply(tool("show_places", place_ids=["mountain-chalet", "not-a-place"]), stop="tool_use"),
        reply(text("Here is a mountain chalet in Slunfeh.")),
    )
    body = ask(client, "bdi shale bl lazi2iye")
    assert body["fallback"] is False and body["reply"].startswith("Here is")
    assert [p["id"] for p in body["places"]] == ["mountain-chalet"]
    # The search result went back to the model, from the database.
    result = json.loads(sent[1][-1]["content"][0]["content"])["result"]
    assert [p["id"] for p in result["places"]] == ["mountain-chalet"]
    assert "Today is" in sent[0][0]["content"]


def test_dates_keep_only_bookable_places_with_totals(client, scripted):
    start = syria_today() + timedelta(days=20)
    search = tool("search_stays", city="damascus", type=None, guests=2, max_price_usd=None, min_bedrooms=None, amenities=[],
                  families_only=False, power_all_day=False, day_use=False, kind="night",
                  check_in=str(start), check_out=str(start + timedelta(days=2)))
    sent = scripted(reply(search, stop="tool_use"), reply(text("ok")))
    ask(client, "Damascus for 2, two nights")
    places = json.loads(sent[1][-1]["content"][0]["content"])["result"]["places"]
    assert places and all(p["total_usd"] == 2 * p["price_per_night_usd"] for p in places)


def test_propose_booking_returns_a_checked_draft(client, scripted):
    start = syria_today() + timedelta(days=30)
    args = dict(place_id="courtyard-house", check_in=str(start), check_out=str(start + timedelta(days=3)), guests=2, kind="night")
    scripted(reply(tool("propose_booking", **args), stop="tool_use"), reply(text("Press Review and book.")))
    body = ask(client, "book the courtyard house")
    assert body["booking"]["place_id"] == "courtyard-house" and body["booking"]["total_usd"] == 135


def test_impossible_booking_is_not_proposed(client, scripted):
    start = syria_today() + timedelta(days=30)
    args = dict(place_id="courtyard-house", check_in=str(start), check_out=str(start + timedelta(days=3)), guests=40, kind="night")
    sent = scripted(reply(tool("propose_booking", **args), stop="tool_use"), reply(text("Too many guests.")))
    body = ask(client, "book it for 40")
    assert body["booking"] is None
    assert json.loads(sent[1][-1]["content"][0]["content"])["result"] == {"error": "too_many_guests"}


def test_conversation_continues_and_history_is_kept(client, scripted):
    sent = scripted(reply(text("Which city?")), reply(text("Great.")))
    first = ask(client, "a chalet please")
    second = ask(client, "Latakia", conversation_id=first["conversation_id"])
    assert second["conversation_id"] == first["conversation_id"]
    # The second call carries the first exchange unchanged, then the new message.
    assert sent[1][:2] == sent[0][:1] + [{"role": "assistant", "content": [{"type": "text", "text": "Which city?"}]}]
    assert sent[1][2]["content"].endswith("Latakia")


def test_falls_back_to_free_search_without_credentials(client, monkeypatch):
    monkeypatch.setattr(assistant, "available", lambda: False)
    body = ask(client, "chalet latakia")
    assert body["fallback"] is True and body["conversation_id"] is None
    assert body["places"] and all(p["type"] == "chalet" for p in body["places"])


def test_falls_back_when_the_model_fails(client, scripted, monkeypatch):
    scripted()

    def broken(messages):
        raise RuntimeError("network")

    monkeypatch.setattr(assistant, "ask_model", broken)
    assert ask(client, "chalet latakia")["fallback"] is True


def test_a_signed_in_conversation_is_private(client, scripted):
    from tests.helpers import account

    scripted(reply(text("hi")))
    account(client, "a@example.com", role="guest")
    mine = ask(client, "hello")["conversation_id"]
    account(client, "b@example.com", role="guest")
    other = client.post("/api/assistant", json={"message": "x", "conversation_id": mine})
    assert other.status_code == 403


def test_message_length_is_limited(client):
    assert client.post("/api/assistant", json={"message": "x" * 501}).status_code == 422


# ---- Gemini ----

def gemini_reply(*parts):
    from google.genai import types

    return types.GenerateContentResponse(candidates=[types.Candidate(content=types.Content(role="model", parts=list(parts)))])


def g_call(name, call_id=None, **args):
    from google.genai import types

    return types.Part(function_call=types.FunctionCall(id=call_id, name=name, args=args),
                      thought_signature=b"sig-" + name.encode())


def g_text(t, thought=False):
    from google.genai import types

    return types.Part(text=t, thought=thought or None)


@pytest.fixture
def gemini_scripted(monkeypatch):
    monkeypatch.setattr(assistant, "available", lambda: True)
    monkeypatch.setattr(assistant, "_allowed_today", lambda: True)
    monkeypatch.setattr(assistant.gemini, "provider", lambda: "gemini")
    sent = []

    def use(*responses):
        queue = list(responses)

        def ask(history):
            from google.genai import types

            # What we store must load back into the SDK's types, as the real call does.
            [types.Content.model_validate(c) for c in history]
            sent.append(json.loads(json.dumps(history)))
            return queue.pop(0)

        monkeypatch.setattr(assistant, "ask_gemini", ask)
        return sent

    return use


def test_gemini_searches_shows_places_and_keeps_signatures(client, gemini_scripted):
    sent = gemini_scripted(
        gemini_reply(g_call("search_stays", "c1", city="latakia", type="chalet")),
        gemini_reply(g_call("show_places", "c2", place_ids=["mountain-chalet"])),
        gemini_reply(g_text("thinking...", thought=True), g_text("شاليه بصلنفة.")),
        gemini_reply(g_text("أهلا")),
    )
    body = ask(client, "بدي شاليه باللاذقية", lang="ar")
    assert body["fallback"] is False and body["reply"] == "شاليه بصلنفة."
    assert [p["id"] for p in body["places"]] == ["mountain-chalet"]
    answer = sent[1][-1]["parts"][0]["function_response"]
    assert answer["id"] == "c1" and [p["id"] for p in answer["response"]["result"]["places"]] == ["mountain-chalet"]
    assert sent[1][1]["parts"][0]["thought_signature"]  # the model's turn went back whole

    second = ask(client, "تمام", conversation_id=body["conversation_id"], lang="ar")
    assert second["conversation_id"] == body["conversation_id"]
    assert len(sent[3]) == 7 and sent[3][:6] == sent[2] + [sent[3][5]]  # the whole first turn, then the new message


def test_gemini_booking_draft_is_checked(client, gemini_scripted):
    start = syria_today() + timedelta(days=30)
    args = dict(place_id="courtyard-house", check_in=str(start), check_out=str(start + timedelta(days=3)), guests=2, kind="night")
    gemini_scripted(gemini_reply(g_call("propose_booking", **args)), gemini_reply(g_text("Press Review and book.")))
    body = ask(client, "book the courtyard house")
    assert body["booking"]["total_usd"] == 135


def test_switching_provider_starts_the_history_again(client, scripted, gemini_scripted, monkeypatch):
    scripted(reply(text("Which city?")))
    first = ask(client, "a chalet please")
    sent = gemini_scripted(gemini_reply(g_text("Latakia it is.")))
    ask(client, "Latakia", conversation_id=first["conversation_id"])
    assert len(sent[0]) == 1 and sent[0][0]["role"] == "user"


def test_gemini_failure_falls_back(client, gemini_scripted, monkeypatch):
    gemini_scripted()

    def broken(history):
        raise RuntimeError("503")

    monkeypatch.setattr(assistant, "ask_gemini", broken)
    assert ask(client, "chalet latakia")["fallback"] is True


def test_other_services_come_from_the_registry():
    out = assistant.other_service({"service": "a clinic"})
    assert {"service": "Tourist guides", "open": True, "where": "#/services"} in out["services"]
    assert "Car rental: open" in assistant.system_prompt() and "Tourist guides: open" in assistant.system_prompt()


# ---- car rental ----

def test_search_show_and_propose_a_car(client, scripted):
    from tests.test_services import day, provider_with_car

    car_id = provider_with_car(client)
    search = tool("search_cars", city="hama", start=day(7), end=day(10), category=None, seats=4, gearbox=None,
                  with_driver=True, delivery="airport_damascus")
    propose = tool("propose_car_rental", car_id=car_id, start=day(7), end=day(10), with_driver=True, delivery="airport_damascus")
    sent = scripted(
        reply(search, stop="tool_use"),
        reply(tool("show_cars", car_ids=[car_id, "not-a-car"]), propose, stop="tool_use"),
        reply(text("A Kia Rio with a driver. Press Review and book.")),
    )
    body = ask(client, "need a car with driver in hama from the damascus airport")
    found = json.loads(sent[1][-1]["content"][0]["content"])["result"]["cars"]
    ours = next(c for c in found if c["id"] == car_id)
    assert ours["total_usd"] == 3 * 30 + 3 * 20 + 15  # car, driver and airport delivery, priced by the server
    assert [c["id"] for c in body["cars"]] == [car_id]
    assert body["car_booking"]["total_usd"] == 165 and body["car_booking"]["with_driver"] is True
    assert body["car_booking"]["delivery"] == "airport_damascus"


def test_impossible_car_rental_is_not_proposed(client, scripted):
    from tests.test_services import day, provider_with_car

    car_id = provider_with_car(client, driver_price=None)
    propose = tool("propose_car_rental", car_id=car_id, start=day(7), end=day(10), with_driver=True, delivery="pickup")
    sent = scripted(reply(propose, stop="tool_use"), reply(text("No driver for that one.")))
    body = ask(client, "that car with a driver")
    assert body["car_booking"] is None
    assert json.loads(sent[1][-1]["content"][0]["content"])["result"] == {"error": "no_driver"}


# ---- transport and guides ----

def test_ride_and_tour_drafts(client, scripted):
    from tests.test_more_services import DRIVER, GUIDE, day, listing

    driver = listing("transport", DRIVER)
    guide = listing("guides", GUIDE, price=70)
    ride = tool("propose_ride", driver_id=driver, date=day(5), time="23:40", start="airport_damascus", end="damascus",
                passengers=2, flight="RB 442")
    tour = tool("propose_tour", guide_id=guide, date=day(6), length="half", people=2, city="palmyra")
    sent = scripted(
        reply(tool("search_rides", start="airport_damascus", end="damascus", passengers=2, vehicle=None),
              tool("search_guides", city="palmyra", date=day(6), language="en", specialty=None, people=2), stop="tool_use"),
        reply(tool("show_services", ids=[driver, guide, "nope"]), ride, tour, stop="tool_use"),
        reply(text("Ready.")),
    )
    body = ask(client, "pick us up at the airport tonight and a guide in palmyra")
    rides = json.loads(sent[1][-1]["content"][0]["content"])["result"]["drivers"]
    assert next(d for d in rides if d["id"] == driver)["ride_price_usd"] == 25
    assert guide in [g["id"] for g in json.loads(sent[1][-1]["content"][1]["content"])["result"]["guides"]]
    assert [s["id"] for s in body["services"]] == [driver, guide]
    ride_draft, tour_draft = body["drafts"]
    assert ride_draft["total_usd"] == 25 and ride_draft["href"].startswith(f"#/ride/{driver}/book?date=")
    assert "flight=RB+442" in ride_draft["href"]
    assert tour_draft["total_usd"] == 40 and tour_draft["city"] == "palmyra"


def test_impossible_ride_is_not_drafted(client, scripted):
    from tests.test_more_services import DRIVER, day, listing

    driver = listing("transport", DRIVER)
    ride = tool("propose_ride", driver_id=driver, date=day(5), time="10:00", start="aleppo", end="homs", passengers=2, flight=None)
    sent = scripted(reply(ride, stop="tool_use"), reply(text("No.")))
    body = ask(client, "aleppo to homs")
    assert body["drafts"] == [] and json.loads(sent[1][-1]["content"][0]["content"])["result"] == {"error": "no_route"}
