import json

import pytest

from app import ai_json, gemini
from app.features import listing_writer as writer

from .helpers import account

URL = "/api/host/listing-writer"
FACTS = {"type": "farm", "city": "hama", "where": {"en": "Orontes", "ar": "العاصي"}, "max_guests": 6, "bedrooms": 2,
         "amenities": ["wifi"], "power_hours": 8, "generator": True, "has_price": True, "photo_count": 4, "has_check_times": True}


@pytest.fixture
def host(client):
    account(client, "writer@example.com")
    return client


def fake_model(monkeypatch, answer):
    """A model that returns `answer` (or raises it), and remembers what it was sent."""
    sent = []

    def ask(system, text, schema, **kwargs):
        sent.append((system, text, schema))
        if isinstance(answer, Exception):
            raise answer
        return answer

    monkeypatch.setattr(gemini, "provider", lambda: "gemini")
    monkeypatch.setattr(ai_json, "ask_json", ask)
    return sent


def draft(extra_en=""):
    return {"name": {"en": "Farm in Orontes, Hama", "ar": "مزرعة بالعاصي بحماة", "fr": "Ferme à Hama", "de": "Bauernhof in Hama"},
            "about": {"en": "A farm with Wi-Fi and a generator for 6 guests. " + extra_en, "ar": "مزرعة فيها واي فاي ومولدة.",
                      "fr": "Une ferme avec Wi-Fi.", "de": "Ein Bauernhof mit WLAN."}}


def test_hosts_only(client):
    assert client.post(URL, json=FACTS).status_code == 401
    account(client, "guest@example.com", role="guest")
    assert client.post(URL, json=FACTS).status_code == 403


def test_template_in_four_languages_from_the_facts_only(host):
    result = host.post(URL, json=FACTS).json()
    assert result["source"] == "template"
    assert result["name"]["en"] == "Farm in Orontes, Hama"
    assert result["name"]["ar"] == "مزرعة بالعاصي، حماة"
    assert set(result["name"]) == set(result["about"]) == {"en", "ar", "fr", "de"}
    facts = writer.Facts(**FACTS)
    for text in result["about"].values():
        assert writer.claimed(text) <= writer.supported(facts, [])
    assert "Guests: up to 6." in result["about"]["en"]
    assert "Wi-Fi" in result["about"]["en"] and "pool" not in result["about"]["en"]
    assert result["missing"] == ["water", "heating", "rules"]


def test_template_output_passes_the_claim_check_with_everything_ticked():
    for heating in ("electric", "diesel", "wood", "gas"):
        for type_ in ("house", "chalet", "farm", "sea"):
            facts = writer.Facts(**{**FACTS, "type": type_, "heating": heating, "water_tank": True, "families_only": True,
                                    "amenities": ["solar", "wifi", "hot_water", "ac", "parking", "pool"]})
            result = writer.from_templates(facts, [])
            have = writer.supported(facts, [])
            for text in [*result["name"].values(), *result["about"].values()]:
                assert not writer.claimed(text) - have, text


def test_checklist_and_nothing_is_saved(host):
    before = host.get("/api/host/places").json()
    result = host.post(URL, json={"type": "house", "city": "damascus"}).json()
    assert result["missing"] == ["area", "photos", "price", "power", "water", "heating", "check_in", "rules"]
    assert host.get("/api/host/places").json() == before


def test_needs_type_and_city(host):
    response = host.post(URL, json={"city": "hama"})
    assert (response.status_code, response.json()["detail"]) == (422, "writer_needs_basics")


def test_notes_go_in_their_own_language_without_unticked_amenities(host):
    body = {**FACTS, "lang": "en", "notes": "Fig trees in the garden. We have a lovely pool. There is no parking"}
    result = host.post(URL, json=body).json()
    assert "Fig trees in the garden." in result["about"]["en"] and "no parking." in result["about"]["en"]
    assert "lovely pool" not in result["about"]["en"]
    assert "Fig" not in result["about"]["de"]
    assert "tick_pool" in result["missing"] and "tick_parking" not in result["missing"]


@pytest.mark.parametrize("secret", [
    "Call me on 0933 123 456", "رقمي ٠٩٣٣١٢٣٤٥٦", "Write to abu.samer@example.com", "abu samer at gmail", "WhatsApp me",
    "We are at 12 Baghdad Street", "شارع بغداد بناية ٥", "Hauptstraße 4", "12 rue de Damas", "3rd floor, flat no 2",
    "zero nine three three one two three", "See www.myfarm.example", "@abusamer on insta", "0933\n123456"])
def test_private_details_never_reach_the_model_or_the_text(host, monkeypatch, secret):
    sent = fake_model(monkeypatch, RuntimeError("down"))
    result = host.post(URL, json={**FACTS, "notes": f"Fig trees. {secret}", "where": {"en": secret[:80]}}).json()
    assert result["notes_removed"] is True
    everything = sent[0][1] + json.dumps([result["name"], result["about"]], ensure_ascii=False)
    for piece in secret.split():
        if len(piece) > 3:
            assert piece not in everything, piece
    assert json.loads(sent[0][1])["facts"].get("area") is None


def test_the_model_gets_only_facts_and_clean_notes(host, monkeypatch):
    sent = fake_model(monkeypatch, draft())
    result = host.post(URL, json={**FACTS, "notes": "Fig trees in the garden.", "has_rules": True}).json()
    assert result["source"] == "ai" and result["about"] == draft()["about"]
    system, text, schema = sent[0]
    message = json.loads(text)
    assert message["host_notes"] == ["Fig trees in the garden."]
    assert set(message["facts"]) == {"type", "city", "area", "guests_up_to", "bedrooms", "amenities", "grid_electricity_hours_a_day", "generator"}
    assert schema["additionalProperties"] is False and schema["required"] == ["name", "about"]


@pytest.mark.parametrize("claim", [
    "There is a pool.", "Enjoy the swimming pool.", "فيها مسبح كبير.", "Avec piscine.", "Mit Schwimmbad.", "Air conditioning.", "فيها مكيف.",
    "Free parking.", "Hot water all day.", "A garden with a view.", "Close to the old city.", "Very quiet.", "Sleeps 9.",
    "It has three bedrooms.", "Electricity 24/7.", "Smoking allowed.", "Only $20.", "Near Damascus.", "Call 0933123456."])
def test_a_draft_claiming_what_the_listing_lacks_is_rejected(host, monkeypatch, claim):
    fake_model(monkeypatch, draft(claim))
    result = host.post(URL, json=FACTS).json()
    assert result["source"] == "template"
    assert claim not in result["about"]["en"]


@pytest.mark.parametrize("answer", [RuntimeError("down"), {}, {"name": {"en": "x"}, "about": {}}, {"name": None, "about": None},
                                    {"name": draft()["name"], "about": {**draft()["about"], "ar": "A farm."}}])
def test_a_broken_answer_falls_back_to_the_template(host, monkeypatch, answer):
    fake_model(monkeypatch, answer)
    assert host.post(URL, json=FACTS).json()["source"] == "template"


def test_rate_limited(host):
    codes = [host.post(URL, json=FACTS).status_code for _ in range(21)]
    assert codes[:20] == [200] * 20 and codes[20] == 429


def test_extra_fields_and_long_notes_are_refused(host):
    assert host.post(URL, json={**FACTS, "notes": "x" * 601}).status_code == 422
    assert host.post(URL, json={**FACTS, "address": "somewhere"}).status_code == 422
