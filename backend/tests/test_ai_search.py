import json
from pathlib import Path

import pytest

from app import ai_search
from app.ai_search import StayFilters


@pytest.fixture(autouse=True)
def fresh(monkeypatch):
    monkeypatch.setattr(ai_search, "has_credentials", lambda: True)
    ai_search.reset()
    yield
    ai_search.reset()


def fake_model(monkeypatch, answer=None, error=None):
    calls = []

    def ask(text):
        calls.append(text)
        if error:
            raise error
        return answer

    monkeypatch.setattr(ai_search, "ask_model", ask)
    return calls


def search(client, q):
    response = client.get("/api/search", params={"q": q})
    assert response.status_code == 200
    return response.json()


def test_short_searches_use_free_rules(client, monkeypatch):
    calls = fake_model(monkeypatch, error=AssertionError("should not be called"))
    body = search(client, "chalet latakia")
    assert body["source"] == "rules" and not calls
    assert body["places"] and all(p["type"] == "chalet" and p["city"] == "latakia" for p in body["places"])


def test_longer_searches_ask_the_model_and_filter_by_its_answer(client, monkeypatch):
    calls = fake_model(monkeypatch, ("stays", StayFilters(type="farm", guests=6, max_price=80, amenities=["solar"])))
    body = search(client, "a farm for 6 people with a pool under 80 dollars")
    assert body["source"] == "ai" and len(calls) == 1
    assert body["places"]
    for p in body["places"]:
        assert p["type"] == "farm" and p["max_guests"] >= 6 and p["price"] <= 80 and "solar" in p["amenities"]


def test_same_question_is_answered_from_memory(client, monkeypatch):
    calls = fake_model(monkeypatch, ("stays", StayFilters(city="damascus")))
    search(client, "somewhere nice in Damascus please")
    search(client, "Somewhere  nice in damascus please")
    assert len(calls) == 1


def test_model_failure_falls_back_to_rules(client, monkeypatch):
    calls = fake_model(monkeypatch, error=RuntimeError("no API key"))
    body = search(client, "a chalet in latakia for 4 people")
    assert body["source"] == "rules" and len(calls) == 1
    assert body["filters"]["type"] == "chalet" and body["filters"]["guests"] == 4
    assert all(p["max_guests"] >= 4 for p in body["places"])
    search(client, "a different question about a farm in hama")
    assert len(calls) == 1  # not retried right after a failure


def test_daily_limit(client, monkeypatch):
    monkeypatch.setenv("AI_SEARCH_DAILY_LIMIT", "1")
    calls = fake_model(monkeypatch, ("stays", StayFilters()))
    assert search(client, "first long question here")["source"] == "ai"
    assert search(client, "second long question here")["source"] == "rules"
    assert len(calls) == 1


def test_other_services_return_no_stays(client, monkeypatch):
    fake_model(monkeypatch, ("other", StayFilters()))
    body = search(client, "I need a car with a driver")
    assert body["service"] == "other" and body["places"] == []


def test_keywords_put_matching_places_first(client, monkeypatch):
    fake_model(monkeypatch, ("stays", StayFilters(keywords=["fountain"])))
    places = search(client, "a house with a fountain please")["places"]
    assert "fountain" in places[0]["about"]["en"].lower()


@pytest.mark.parametrize("text, expected", [
    ("مزرعة في حماة لستة 6 أشخاص مع مسبح", {"type": "farm", "city": "hama", "guests": 6, "amenities": ["pool"]}),
    ("chalet à Lattaquié pour 4 personnes moins de 60$", {"type": "chalet", "city": "latakia", "guests": 4, "max_price": 60}),
    ("Bauernhof für 8 Personen mit WLAN", {"type": "farm", "guests": 8, "amenities": ["wifi"]}),
])
def test_rules_understand_four_languages(text, expected):
    filters = ai_search.rules(text).model_dump()
    for key, value in expected.items():
        assert filters[key] == value, (key, filters)


def test_no_credentials_skips_the_model(client, monkeypatch):
    monkeypatch.setattr(ai_search, "has_credentials", lambda: False)
    calls = fake_model(monkeypatch, error=AssertionError("should not be called"))
    assert search(client, "a farm in hama for six people")["source"] == "rules" and not calls


EXAMPLES = json.loads((Path(__file__).parent / "search_examples.json").read_text(encoding="utf-8"))


@pytest.mark.parametrize("example", [e for e in EXAMPLES if e["rules"]], ids=lambda e: e["q"])
def test_rules_understand_dialect_and_slang(example):
    """The free rules handle these; the rest need the model (see app.check_ai_search)."""
    filters = ai_search.rules(example["q"]).model_dump()
    for key, value in example["expect"].items():
        got = filters[key]
        if isinstance(value, list):
            assert set(value) <= set(got), (key, filters)
        else:
            assert got == value, (key, filters)


def test_short_words_do_not_match_inside_other_words():
    filters = ai_search.rules("between the parks at the cabinet").model_dump()
    assert filters["type"] is None and filters["amenities"] == []
    assert ai_search.rules("pour un chalet").guests is None


def test_cheap_lists_lowest_prices_first(client, monkeypatch):
    fake_model(monkeypatch, ("stays", StayFilters(keywords=["cheap"])))
    prices = [p["price"] for p in search(client, "something cheap please thanks")["places"]]
    assert prices == sorted(prices)


def test_gemini_answer_is_used_when_gemini_is_the_provider(monkeypatch):
    from app import gemini

    monkeypatch.setattr(gemini, "provider", lambda: "gemini")
    monkeypatch.setattr(ai_search, "ask_gemini", lambda text: {**StayFilters(city="tartus").model_dump(), "service": "stays"})
    service, filters = ai_search.ask_model("a chalet by the sea in tartus")
    assert service == "stays" and filters.city == "tartus"


def test_settings_file_does_not_override_the_environment(tmp_path, monkeypatch):
    from app import settings

    env = tmp_path / ".env"
    env.write_text('# comment\nBNB_TEST_A="one"\nBNB_TEST_B=two\n', encoding="utf-8")
    monkeypatch.setenv("BNB_TEST_B", "kept")
    monkeypatch.delenv("BNB_SKIP_DOTENV")
    monkeypatch.delenv("BNB_TEST_A", raising=False)
    settings.load_env_file(env)
    import os
    assert os.environ["BNB_TEST_A"] == "one" and os.environ["BNB_TEST_B"] == "kept"
    monkeypatch.delenv("BNB_TEST_A")


def test_a_freshly_booted_machine_still_asks_the_model(client, monkeypatch):
    """On Linux time.monotonic() counts from boot: a server started a minute after boot must not think the model just failed."""
    import time

    calls = fake_model(monkeypatch, ("stays", StayFilters(type="farm")))
    monkeypatch.setattr(time, "monotonic", lambda: 42.0)
    assert search(client, "a farm for six people near Hama")["source"] == "ai" and len(calls) == 1


def test_a_search_with_no_match_drops_the_wish_that_failed_and_says_which(client):
    """No farm with a pool in Hama: show the farms of Hama and say the pool was dropped, not an empty page."""
    body = client.get("/api/search", params={"q": "farm pool hama"}).json()
    assert body["relaxed"] == ["amenities"] and body["places"] and all(p["city"] == "hama" for p in body["places"])
    exact = client.get("/api/search", params={"q": "farm hama"}).json()
    assert exact["relaxed"] == [] and exact["places"]
    nothing = client.get("/api/search", params={"q": "chalet pool hama"}).json()  # no chalet in Hama at all
    assert nothing["places"] == [] or nothing["relaxed"]
