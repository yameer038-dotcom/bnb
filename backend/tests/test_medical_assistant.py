"""The assistant's medical trip tools (docs/medical-trips.md)."""

from datetime import timedelta

from app.clock import syria_today
from tests.test_assistant import ask, reply, scripted, text, tool  # noqa: F401  (scripted is a fixture)


def soon() -> str:
    return str(syria_today() + timedelta(days=20))


def test_clinics_are_found_and_a_trip_is_priced_by_the_server(client, scripted):  # noqa: F811
    start = soon()
    sent = scripted(
        reply(tool("search_clinics", procedure="dental_implants", city="damascus"), stop="tool_use"),
        reply(tool("propose_medical_trip", clinic_id="clinic-demo-1", procedure="dental_implants", start=start, guests=2,
                   airport="damascus"), stop="tool_use"),
        reply(text("Here is your plan.")),
    )
    body = ask(client, "dental implants in Damascus, 2 of us")
    assert "clinic-demo-1" in str(sent[1][-1])
    trip = body["medical"]
    plan = client.get("/api/medical/plan", params={"clinic_id": "clinic-demo-1", "procedure": "dental_implants", "start": start,
                                                   "guests": 2, "airport": "damascus"}).json()
    assert trip["cost"] == plan["cost"] and trip["end"] == plan["end"]
    assert trip["href"] == f"#/medical?clinic_id=clinic-demo-1&procedure=dental_implants&start={start}&guests=2&airport=damascus"


def test_errors_go_back_to_the_model_and_no_card_is_shown(client, scripted):  # noqa: F811
    sent = scripted(
        reply(tool("propose_medical_trip", clinic_id="clinic-demo-1", procedure="lasik", start=soon(), guests=1, airport=None),
              stop="tool_use"),
        reply(tool("propose_medical_trip", clinic_id="clinic-demo-1", procedure="dental_implants", start="next week", guests=1,
                   airport=None), stop="tool_use"),
        reply(text("That clinic does not do that.")),
    )
    body = ask(client, "lasik at the dental centre")
    assert body["medical"] is None
    assert "procedure_not_offered" in str(sent[1][-1]) and "bad_request" in str(sent[2][-1])


def test_without_the_ai_a_medical_question_points_to_the_trip_builder(client, monkeypatch):
    from app.features import assistant

    monkeypatch.setattr(assistant, "available", lambda: False)
    for message in ("I need a dentist with a driver", "بدي زراعة أسنان بالشام"):
        body = ask(client, message)
        assert body["fallback"] and body["service"] == "medical" and not body["places"]


def test_the_assistant_is_told_not_to_give_medical_advice():
    from app.features import assistant

    assert "Never give medical advice" in assistant.system_prompt()
    assert {"search_clinics", "propose_medical_trip"} <= {t["name"] for t in assistant.TOOLS}


def test_too_many_people_shows_no_card(client, scripted):  # noqa: F811
    sent = scripted(
        reply(tool("propose_medical_trip", clinic_id="clinic-demo-1", procedure="dental_implants", start=soon(), guests=45,
                   airport=None), stop="tool_use"),
        reply(text("At most 30 people.")),
    )
    assert ask(client, "45 of us")["medical"] is None
    assert "too_many_guests" in str(sent[1][-1])


def test_the_card_link_uses_the_iso_date(client, scripted):  # noqa: F811
    start = soon()
    scripted(
        reply(tool("propose_medical_trip", clinic_id="clinic-demo-1", procedure="dental_implants", start=start.replace("-", ""),
                   guests=1, airport=None), stop="tool_use"),
        reply(text("Here it is.")),
    )
    assert f"start={start}&" in ask(client, "implants")["medical"]["href"]


def test_without_ai_every_procedure_name_is_recognised():
    from app.features.assistant import wanted_service
    from app.features.medical_trips import PROCEDURES

    for names in PROCEDURES.values():
        for name in names.values():
            assert wanted_service(name) == "medical", name


def test_without_ai_stay_searches_are_not_medical():
    from app.features.assistant import wanted_service

    for words in ("chalet in Latakia with a pool", "farm near Hama for a family day", "مزرعة بحماة مع مسبح", "بيت عربي بالشام القديمة",
                  "شاليه عالبحر", "maison à Tartous pour 4 personnes", "Ferienhaus in Latakia mit Pool", "check in Friday, house in Aleppo"):
        assert wanted_service(words) != "medical", words


def test_without_ai_ordinary_words_for_each_treatment_are_recognised():
    from app.features.assistant import wanted_service

    for words in (
        "Ich möchte in Damaskus meine Augen lasern lassen", "Je veux me faire opérer des yeux au laser à Damas",
        "I want my eyes lasered, laser surgery in Damascus", "بدي اعمل ليزر لعيوني بالشام", "عملية عيون بحلب",
        "I need two implants", "بدي ازرع شعر", "Ich will mir Haare verpflanzen lassen", "Je voudrais refaire mes dents",
        "Meine Zähne machen lassen", "I want a check-up in Aleppo", "بدي اعمل تحاليل بالشام", "une greffe capillaire en Syrie",
    ):
        assert wanted_service(words) == "medical", words


def test_without_ai_place_names_and_views_are_not_medical():
    from app.features.assistant import wanted_service

    for words in ("شاليه بعين الفيجة", "مزرعة بعيون الوادي", "بيت مع اطلالة حلوة", "chambre avec vue sur la mer",
                  "Haus mit Blick aufs Meer in Tartus", "a house with a view near the citadel", "farm with check-in after 6 pm"):
        assert wanted_service(words) != "medical", words


def test_without_ai_a_place_near_a_clinic_is_a_stay_search():
    from app.features.assistant import wanted_service

    for words in ("flat near a dental clinic", "a hotel close to the eye clinic in Damascus", "فندق قريب من عيادة",
                  "شقة جنب طبيب الأسنان بالمزة", "appartement près d'une clinique dentaire", "chambre à côté de la clinique",
                  "Wohnung in der Nähe einer Zahnklinik", "Hotel nahe der Klinik in Aleppo"):
        assert wanted_service(words) != "medical", words
    for words in ("dental implants and a hotel", "بدي زراعة أسنان وفندق", "implants dentaires et un logement",
                  "Zahnimplantate mit Unterkunft", "a clinic near Mezzeh"):
        assert wanted_service(words) == "medical", words


def test_from_the_travel_side_the_clinics_stay_out_and_the_answer_points_to_the_medical_side(client, scripted):  # noqa: F811
    sent = scripted(
        reply(tool("search_clinics", procedure="dental_implants", city="damascus"), stop="tool_use"),
        reply(text("That is on the Medical tourism side.")),
    )
    body = client.post("/api/assistant", json={"message": "dental implants in Damascus", "lang": "en", "side": "travel"}).json()
    told = str(sent[1][-1])
    assert "medical_side_only" in told and "clinic-demo" not in told
    assert body["service"] == "medical" and body["medical"] is None


def test_an_ordinary_travel_question_does_not_point_to_the_medical_side(client, scripted):  # noqa: F811
    scripted(reply(text("Which dates?")))
    body = client.post("/api/assistant", json={"message": "a house in Hama", "lang": "en", "side": "travel"}).json()
    assert body["reply"] == "Which dates?" and body["service"] is None
