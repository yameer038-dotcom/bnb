"""The trip builder: plain words to ordered legs."""

from datetime import timedelta

from app.clock import syria_today
from app.features import trip_builder

EXAMPLE = {
    "start_date": None, "travellers": 2,
    "legs": [
        {"kind": "stay", "city": "tartus", "nights": 2, "stay_type": "chalet"},
        {"kind": "ride", "from_place": None, "to_place": "aleppo"},
        {"kind": "stay", "city": "aleppo", "nights": 3, "stay_type": "house"},
        {"kind": "ride", "from_place": "aleppo", "to_place": "airport_damascus"},
    ],
}


def test_parse_turns_words_into_legs(client, monkeypatch):
    monkeypatch.setattr(trip_builder, "ask_model", lambda text: EXAMPLE)
    trip = client.post("/api/trip-builder/parse", json={"message": "tartus chalet 2 days, car to aleppo..."}).json()
    assert [leg["kind"] for leg in trip["legs"]] == ["stay", "ride", "stay", "ride"]
    assert trip["legs"][1] == {"kind": "ride", "from_place": "tartus", "to_place": "aleppo"}  # the start filled from the stay before
    assert trip["legs"][3]["to_place"] == "airport_damascus" and trip["travellers"] == 2


def test_cleaning_drops_bad_legs_and_bounds_numbers():
    legs = trip_builder.clean_legs([
        {"kind": "stay", "city": "atlantis", "nights": 2},
        {"kind": "stay", "city": "hama", "nights": 99, "stay_type": "castle"},
        {"kind": "ride", "from_place": "hama", "to_place": "hama"},
        {"kind": "ride", "from_place": None, "to_place": None},
        {"kind": "guide", "city": "hama", "length": "all week"},
        {"kind": "teleport"},
    ])
    assert legs == [{"kind": "stay", "city": "hama", "nights": 30, "stay_type": None},
                    {"kind": "guide", "city": "hama", "length": "full"}]


def test_many_cities_are_fine():
    cities = ["damascus", "homs", "hama", "aleppo", "latakia", "tartus", "palmyra"] * 2
    legs = []
    for city in cities:
        legs += [{"kind": "stay", "city": city, "nights": 1}, {"kind": "ride", "from_place": None, "to_place": None}]
    cleaned = trip_builder.clean_legs(legs)
    assert sum(leg["kind"] == "stay" for leg in cleaned) == 14
    assert all(leg["from_place"] != leg["to_place"] for leg in cleaned if leg["kind"] == "ride")


def test_past_start_dates_are_dropped():
    yesterday = str(syria_today() - timedelta(days=1))
    assert trip_builder.clean_trip({**EXAMPLE, "start_date": yesterday})["start_date"] is None
    soon = str(syria_today() + timedelta(days=9))
    assert trip_builder.clean_trip({**EXAMPLE, "start_date": soon})["start_date"] == soon


def test_without_ai_the_person_builds_it_by_hand(client, monkeypatch):
    def broken(text):
        raise RuntimeError("no_ai")

    monkeypatch.setattr(trip_builder, "ask_model", broken)
    assert client.post("/api/trip-builder/parse", json={"message": "tartus then aleppo"}).json()["detail"] == "ai_unavailable"


def test_the_assistant_hands_over_a_trip(client, monkeypatch):
    from tests.test_assistant import ask, reply, text, tool
    from app.features import assistant

    monkeypatch.setattr(assistant, "available", lambda: True)
    monkeypatch.setattr(assistant, "_allowed_today", lambda: True)
    monkeypatch.setattr(assistant.gemini, "provider", lambda: "anthropic")
    queue = [reply(tool("plan_trip", **EXAMPLE), stop="tool_use"), reply(text("Your trip is laid out."))]
    monkeypatch.setattr(assistant, "ask_model", lambda messages: queue.pop(0))
    body = ask(client, "tartus then aleppo then the airport")
    assert [leg["kind"] for leg in body["trip"]["legs"]] == ["stay", "ride", "stay", "ride"]


def test_every_example_driver_drives_between_all_cities(client):
    found = client.get("/api/transport", params={"start": "tartus", "end": "aleppo"}).json()
    assert len(found) >= 2
    assert client.get("/api/transport", params={"start": "aleppo", "end": "airport_damascus"}).json()


def test_a_busy_gemini_model_falls_back_to_the_next(monkeypatch):
    from app import gemini

    tried = []

    class Models:
        def generate_content(self, model, contents, config):
            tried.append(model)
            if model == "busy-model":
                raise RuntimeError("503 UNAVAILABLE. high demand")
            return "answer"

    monkeypatch.setattr(gemini, "client", lambda: type("C", (), {"models": Models()})())
    monkeypatch.setenv("GEMINI_MODEL", "busy-model")
    monkeypatch.setenv("GEMINI_FALLBACKS", "backup-model")
    assert gemini.generate("hi", None) == "answer" and tried == ["busy-model", "backup-model"]


def test_other_gemini_errors_are_not_retried(monkeypatch):
    import pytest
    from app import gemini

    class Models:
        def generate_content(self, model, contents, config):
            raise RuntimeError("400 INVALID_ARGUMENT")

    monkeypatch.setattr(gemini, "client", lambda: type("C", (), {"models": Models()})())
    with pytest.raises(RuntimeError, match="400"):
        gemini.generate("hi", None)
