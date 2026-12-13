import json
from datetime import date, timedelta
from types import SimpleNamespace

import pytest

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
    result = json.loads(sent[1][-1]["content"][0]["content"])
    assert [p["id"] for p in result["places"]] == ["mountain-chalet"]
    assert "Today is" in sent[0][0]["content"]


def test_dates_keep_only_bookable_places_with_totals(client, scripted):
    start = date.today() + timedelta(days=20)
    search = tool("search_stays", city="damascus", type=None, guests=2, max_price_usd=None, min_bedrooms=None, amenities=[],
                  families_only=False, power_all_day=False, day_use=False, kind="night",
                  check_in=str(start), check_out=str(start + timedelta(days=2)))
    sent = scripted(reply(search, stop="tool_use"), reply(text("ok")))
    ask(client, "Damascus for 2, two nights")
    places = json.loads(sent[1][-1]["content"][0]["content"])["places"]
    assert places and all(p["total_usd"] == 2 * p["price_per_night_usd"] for p in places)


def test_propose_booking_returns_a_checked_draft(client, scripted):
    start = date.today() + timedelta(days=30)
    args = dict(place_id="courtyard-house", check_in=str(start), check_out=str(start + timedelta(days=3)), guests=2, kind="night")
    scripted(reply(tool("propose_booking", **args), stop="tool_use"), reply(text("Press Review and book.")))
    body = ask(client, "book the courtyard house")
    assert body["booking"]["place_id"] == "courtyard-house" and body["booking"]["total_usd"] == 135


def test_impossible_booking_is_not_proposed(client, scripted):
    start = date.today() + timedelta(days=30)
    args = dict(place_id="courtyard-house", check_in=str(start), check_out=str(start + timedelta(days=3)), guests=40, kind="night")
    sent = scripted(reply(tool("propose_booking", **args), stop="tool_use"), reply(text("Too many guests.")))
    body = ask(client, "book it for 40")
    assert body["booking"] is None
    assert json.loads(sent[1][-1]["content"][0]["content"]) == {"error": "too_many_guests"}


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
