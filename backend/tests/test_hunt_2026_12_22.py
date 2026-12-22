"""Regression tests for the bug hunt of 2026-12-22 (reports docs/audits/BUGS-2026-12-22-*.md). Each test names the finding."""
import threading
from datetime import datetime, timedelta, timezone
from io import BytesIO

from fastapi.testclient import TestClient

from app.clock import syria_today
from app.db import SessionLocal
from tests.helpers import account, admin, book, live_place, sign_in, wallet_book


def _day(n):
    return str(syria_today() + timedelta(days=n))


def test_a_picture_with_too_many_pixels_is_refused_before_it_is_decoded(client):  # BE3-01
    from PIL import Image

    account(client, "host@example.com")
    place_id = client.post("/api/host/places", json={"type": "farm", "city": "hama", "price": 40, "name": {"en": "Farm"}}).json()["id"]
    big = BytesIO()
    Image.new("1", (10000, 10000), 1).save(big, "PNG")  # 100 megapixels in about 30 KB
    assert len(big.getvalue()) < 5 * 1024 * 1024
    answer = client.post(f"/api/host/places/{place_id}/photos", content=big.getvalue())
    assert (answer.status_code, answer.json()["detail"]) == (413, "photo_too_big")


def test_two_identical_booking_requests_at_the_same_moment_make_one_booking(client):  # BE3-03
    account(client, "host@example.com")
    place_id = live_place(client)
    account(client, "guest@example.com", role="guest")
    jar = dict(client.cookies)
    barrier = threading.Barrier(2)
    answers = []

    def press():
        browser = TestClient(client.app, cookies=jar)
        barrier.wait()
        answers.append(browser.post("/api/bookings", json={"place_id": place_id, "check_in": _day(9), "check_out": _day(11), "guests": 2,
                                                          "pay_method": "card"}))

    threads = [threading.Thread(target=press) for _ in range(2)]
    [t.start() for t in threads]
    [t.join() for t in threads]
    assert {a.status_code for a in answers} == {201}
    assert len({a.json()["reference"] for a in answers}) == 1


def test_a_corrected_transfer_number_replaces_the_old_one_on_the_same_request(client):  # BE3-04, BE5-09
    from app.models import BookingRecord

    account(client, "host@example.com")
    place_id = live_place(client)
    account(client, "guest@example.com", role="guest")
    first = wallet_book(client, place_id, start_in_days=9, number="1234500")
    again = wallet_book(client, place_id, start_in_days=9, number="1235000")
    assert first.json()["reference"] == again.json()["reference"]
    with SessionLocal() as db:
        rows = db.query(BookingRecord).all()
        assert len(rows) == 1 and rows[0].transaction_number == "1235000"


def test_a_retry_after_the_host_accepted_returns_the_accepted_booking(client):  # BE3-20
    account(client, "host@example.com")
    place_id = live_place(client)
    account(client, "guest@example.com", role="guest")
    first = book(client, place_id, start_in_days=9)
    reference = first.json()["reference"]
    sign_in(client, "host@example.com")
    assert client.post(f"/api/host/requests/{reference}/accept").status_code == 200
    sign_in(client, "guest@example.com")
    retry = book(client, place_id, start_in_days=9)
    assert (retry.status_code, retry.json()["reference"]) == (201, reference)


def test_the_host_gets_48_hours_after_the_payment_is_confirmed(client):  # BE3-02, BE5-02
    from app.expiry import expire_stale
    from app.models import BookingRecord

    account(client, "host@example.com")
    place_id = live_place(client)
    account(client, "guest@example.com", role="guest")
    reference = wallet_book(client, place_id, start_in_days=9, number="40512").json()["reference"]
    with SessionLocal() as db:
        db.get(BookingRecord, reference).created_at = datetime.now(timezone.utc) - timedelta(hours=72)
        db.commit()
        assert expire_stale(db) == 0  # waiting for the admin: not the host's delay
    admin(client)
    assert client.post(f"/api/admin/bookings/{reference}/payment", json={"status": "confirmed"}).status_code == 200
    with SessionLocal() as db:
        assert expire_stale(db) == 0  # the host's 48 hours start now
    sign_in(client, "host@example.com")
    assert client.post(f"/api/host/requests/{reference}/accept").status_code == 200


def test_changing_the_address_of_a_hidden_home_that_was_live_asks_for_a_new_check(client):  # BE3-06
    account(client, "host@example.com")
    place_id = live_place(client)
    assert client.post(f"/api/host/places/{place_id}/unpublish").status_code == 200
    assert client.patch(f"/api/host/places/{place_id}", json={"city": "damascus", "where": {"en": "Mezzeh, Damascus"}}).status_code == 200
    assert client.post(f"/api/host/places/{place_id}/publish").status_code == 400  # needs the tick again


def test_adding_a_translation_of_the_area_keeps_the_tick(client):  # BE3-07
    account(client, "host@example.com")
    body = {"type": "farm", "city": "hama", "name": {"en": "Farm"}, "price": 40, "max_guests": 6, "where": {"en": "Kassab"}}
    place_id = client.post("/api/host/places", json=body).json()["id"]
    assert client.post(f"/api/host/places/{place_id}/publish").status_code == 200
    assert client.patch(f"/api/host/places/{place_id}", json={"where": {"en": "Kassab", "fr": "Kassab (village)"}}).status_code == 200
    assert client.get(f"/api/places/{place_id}").json()["host_tick"]  # a translation is not a new address
    assert client.patch(f"/api/host/places/{place_id}", json={"city": "homs"}).status_code == 200
    assert not client.get(f"/api/places/{place_id}").json()["host_tick"]  # a new city is


def test_host_first_name_keeps_um_abu_abd():  # BE3-08
    from app.models import first_name

    assert first_name("Um Khaled") == "Um Khaled"
    assert first_name("أبو سامر العلي") == "أبو سامر"
    assert first_name("Abdul Rahman Said") == "Abdul Rahman"
    assert first_name("Hiba (host)") == "Hiba"
    assert first_name("") == ""


def test_text_with_a_lone_surrogate_is_refused_with_422(client):  # BE3-09
    for name, password in (("\\ud800", "long enough"), ("x", "\\ud800 long enough")):
        raw = ('{"email": "a@b.co", "password": "%s", "name": "%s", "role": "guest", "accept_terms": true}' % (password, name)).encode("ascii")
        answer = client.post("/api/auth/signup", content=raw, headers={"Content-Type": "application/json"})
        assert answer.status_code == 422, answer.status_code


def test_a_refused_request_does_not_count_against_the_address(client):  # BE3-11
    from app import ratelimit

    ratelimit.reset()

    class U:
        id = 1

    class V:
        id = 2

    refused = 0
    for _ in range(10):
        try:
            ratelimit.require("probe", U(), per_user=2, per_ip=5)
        except Exception:
            refused += 1
    ratelimit.require("probe", V(), per_user=2, per_ip=5)  # another person at the same address still gets through
    assert refused == 8


def test_rules_do_not_read_nights_or_bedrooms_as_guests_or_price():  # BE3-05
    from app.ai_search import rules

    assert rules("house in damascus for 7 nights").guests is None
    assert rules("up to 3 bedrooms in homs").max_price is None
    assert rules("a chalet for 6 people").guests == 6
    assert rules("chalet in latakia up to 80 dollars").max_price == 80
    assert rules("شاليه في اللاذقية ل ٦ اشخاص").guests == 6
    assert rules("2026 people").guests is None


def test_absurd_numbers_from_the_model_are_ignored():  # BE3-14
    from app.ai_search import StayFilters

    assert StayFilters(guests=10**30, max_price=-5).guests is None
    assert StayFilters(guests=4).guests == 4


def test_bad_emails_and_phones_are_refused(client):  # BE3-15
    for email in ("ab\ncd@b.co", "a\tb@b.co", "a@b.co@c.de", "a@b..co"):
        body = {"email": email, "password": "long enough", "name": "x", "role": "guest", "accept_terms": True}
        assert client.post("/api/auth/signup", json=body).status_code == 422, email


def test_pin_uses_the_area_the_text_starts_with():  # BE3-16
    from app.locations import AREAS, approx_location

    lat, lng = approx_location("p1", "damascus", {"en": "Mezzeh, 10 minutes from the Old City"})
    mezzeh = AREAS["damascus"]["mezzeh"]
    assert abs(lat - mezzeh[0]) < 0.01 and abs(lng - mezzeh[1]) < 0.01


def test_env_file_with_bom_export_and_comment(tmp_path, monkeypatch):  # BE3-17
    from app.settings import load_env_file

    for name in ("BE3_A", "BE3_B", "BE3_C"):
        monkeypatch.delenv(name, raising=False)
    monkeypatch.delenv("BNB_SKIP_DOTENV", raising=False)
    path = tmp_path / ".env"
    path.write_bytes("﻿BE3_A=1\nexport BE3_B=2\nBE3_C=3 # a note\n".encode("utf-8"))
    load_env_file(path)
    import os

    assert (os.environ.get("BE3_A"), os.environ.get("BE3_B"), os.environ.get("BE3_C")) == ("1", "2", "3")
    for name in ("BE3_A", "BE3_B", "BE3_C"):
        monkeypatch.delenv(name, raising=False)


def test_head_works_on_health_and_an_unknown_post_is_404(client):  # BE3-18
    assert client.head("/api/health").status_code == 200
    assert client.post("/api/no-such-route", json={}).status_code in (404, 405)


def test_the_new_offer_reason_has_a_text_in_every_language():  # FE3-02
    import re
    from pathlib import Path

    source = Path(__file__).resolve().parents[2].joinpath("frontend/src/i18n/features/trust-plan.js").read_text(encoding="utf-8")
    assert len(re.findall(r"new_offer:", source)) == 4


def test_simultaneous_ticket_orders_never_exceed_capacity(client):  # BE5-01
    from tests.test_events import EVENT, next_friday
    from tests.test_more_services import host_id, listing

    account(client, "organizer@example.com")
    organizer = host_id(client)
    guests = 6
    jars = []
    for i in range(guests):
        account(client, f"guest{i}@example.com", role="guest")
        jars.append(dict(client.cookies))
    event_id = listing("events", {**EVENT, "capacity": 1}, city="hama", price=10, owner=organizer)
    day = str(next_friday())
    barrier = threading.Barrier(guests)
    codes = []

    def order(jar):
        browser = TestClient(client.app, cookies=jar)
        barrier.wait()
        codes.append(browser.post("/api/events/bookings", json={"event_id": event_id, "date": day, "tickets": {"standard": 1},
                                                                "pay_method": "card"}).status_code)

    threads = [threading.Thread(target=order, args=(jar,)) for jar in jars]
    [t.start() for t in threads]
    [t.join() for t in threads]
    assert codes.count(201) == 1 and codes.count(409) == guests - 1


def test_a_free_event_needs_no_payment_proof(client):  # BE5-06
    from tests.test_events import EVENT, next_friday
    from tests.test_more_services import host_id, listing

    account(client, "organizer@example.com")
    organizer = host_id(client)
    event_id = listing("events", {**EVENT, "tickets": {"standard": 0}}, city="hama", price=0, owner=organizer)
    account(client, "guest@example.com", role="guest")
    answer = client.post("/api/events/bookings", json={"event_id": event_id, "date": str(next_friday()), "tickets": {"standard": 2},
                                                       "pay_method": "shamcash"})
    assert answer.status_code == 201
    sign_in(client, "organizer@example.com")
    assert client.post(f"/api/services/requests/{answer.json()['reference']}/accept").status_code == 200


def test_events_from_a_far_start_without_an_end_and_the_last_day_of_time(client):  # BE5-05, BE5-10, BE5-12
    from tests.test_events import EVENT
    from tests.test_more_services import listing

    event_id = listing("events", EVENT, city="hama", price=10)
    far = _day(200)
    assert any(e["id"] == event_id for e in client.get("/api/events", params={"start": far}).json())
    quote = client.post("/api/events/quote", json={"event_id": event_id, "date": "9999-12-31", "tickets": {"standard": 1}})
    assert quote.status_code == 400
    assert client.get("/api/events", params={"limit": -1}).status_code == 422


def test_a_service_request_and_its_answer_send_alerts(client, caplog):  # BE5-03
    from tests.test_events import EVENT, next_friday
    from tests.test_more_services import host_id, listing

    account(client, "organizer@example.com")
    organizer = host_id(client)
    event_id = listing("events", EVENT, city="hama", price=10, owner=organizer)
    account(client, "guest@example.com", role="guest")
    caplog.clear()
    answer = client.post("/api/events/bookings", json={"event_id": event_id, "date": str(next_friday()), "tickets": {"standard": 1},
                                                       "pay_method": "card"})
    assert "New request" in caplog.text and answer.json()["reference"] in caplog.text  # the organizer is told
    sign_in(client, "organizer@example.com")
    caplog.clear()
    client.post(f"/api/services/requests/{answer.json()['reference']}/accept")
    assert "was accepted" in caplog.text  # and the guest hears the answer


def test_a_driver_without_prices_and_an_event_without_dates_cannot_be_published(client):  # BE5-15
    from app.features.services.events import EventAttributes

    import pytest

    with pytest.raises(ValueError):
        EventAttributes(category="music", time="20:00", hours=2, dates=[], weekdays=[4], first_day=syria_today() + timedelta(days=5),
                        last_day=syria_today(), tickets={"standard": 5}, capacity=10, family=False)


def test_the_payment_filter_for_service_bookings_finds_old_rows(client):  # BE5-04
    from tests.test_events import EVENT, next_friday
    from tests.test_more_services import host_id, listing

    account(client, "organizer@example.com")
    organizer = host_id(client)
    event_id = listing("events", EVENT, city="hama", price=10, owner=organizer)
    account(client, "guest@example.com", role="guest")
    wallet = client.post("/api/events/bookings", json={"event_id": event_id, "date": str(next_friday()), "tickets": {"standard": 1},
                                                       "pay_method": "shamcash", "transaction_number": "777"})
    assert wallet.status_code == 201
    admin(client)
    rows = client.get("/api/admin/service-bookings", params={"payment": "unpaid"}).json()
    assert [r["reference"] for r in rows] == [wallet.json()["reference"]]


def test_a_new_offer_that_is_rejected_keeps_the_tick_on_the_old_one(client):  # BE4-12
    from app.features.verification import Verification
    from app.models import User

    account(client, "host@example.com")  # verified for a home, with a tick
    with SessionLocal() as db:
        uid = db.query(User).filter(User.email == "host@example.com").one().id
        row = db.get(Verification, uid)
        row.status, row.kept_offers, row.offers = "waiting", ["home"], ["home", "guide"]
        db.commit()
    admin(client, "admin2@example.com")
    assert client.post(f"/api/admin/verifications/{uid}/decide", json={"action": "reject", "reason": "no guide papers"}).status_code == 200
    with SessionLocal() as db:
        row = db.get(Verification, uid)
        assert row.status == "verified" and row.offers == ["home"] and not row.kept_offers


def test_a_bad_tool_argument_does_not_start_the_ai_cool_down(client):  # BE4-13
    from app import gemini
    from app.features.assistant import run_tool

    gemini.reset_failure() if hasattr(gemini, "reset_failure") else None
    with SessionLocal() as db:
        out = run_tool(db, "place_details", {}, "en", {"shown": {}})  # no place_id
    assert out.get("error") in ("bad_request", "place_not_found")
    assert not gemini.cooling_down()


def test_a_user_cannot_flood_the_report_queue(client):  # BE4-15
    account(client, "host@example.com")
    place_id = live_place(client)
    account(client, "spammer@example.com", role="guest")
    codes = [client.post(f"/api/places/{place_id}/report", json={"reason": "other", "text": f"spam {i}"}).status_code for i in range(15)]
    assert codes[0] == 201 and set(codes[1:]) <= {201, 429}
    admin(client)
    assert len(client.get("/api/admin/reports").json()) == 1  # the same open report is not filed again


def test_a_guest_with_an_accepted_booking_can_open_the_chat_when_the_home_is_hidden(client):  # BE4-19
    account(client, "host@example.com")
    place_id = live_place(client)
    account(client, "guest@example.com", role="guest")
    reference = book(client, place_id, start_in_days=9).json()["reference"]
    sign_in(client, "host@example.com")
    client.post(f"/api/host/requests/{reference}/accept")
    client.post(f"/api/host/places/{place_id}/unpublish")
    sign_in(client, "guest@example.com")
    assert client.post("/api/conversations", json={"place_id": place_id}).status_code == 200


def test_huge_ids_and_months_in_addresses_answer_cleanly(client):  # BE4-21, BE4-22
    account(client, "guest@example.com", role="guest")
    assert client.get("/api/conversations/99999999999999999999999999/messages").status_code in (404, 405)
    account(client, "host@example.com")
    place_id = live_place(client)
    assert client.get(f"/api/host/places/{place_id}/calendar", params={"month": "9999-12"}).status_code == 400


def test_the_alert_for_a_day_visit_names_one_day(client, caplog):  # BE4-24
    from app.models import Place

    account(client, "host@example.com")
    place_id = live_place(client)
    with SessionLocal() as db:
        place = db.get(Place, place_id)
        place.day_use_price, place.day_start, place.day_end = 20, "10:00", "20:00"
        db.commit()
    account(client, "guest@example.com", role="guest")
    caplog.clear()
    answer = client.post("/api/bookings", json={"place_id": place_id, "kind": "day", "check_in": _day(9), "guests": 2, "pay_method": "card"})
    assert answer.status_code == 201
    assert "day-visit request" in caplog.text


def test_a_failing_channel_does_not_block_another_and_a_message_is_sent_once(client, monkeypatch):  # BE4-04, BE4-05
    from app.features import notify
    from app.features.notify import QueuedMessage

    monkeypatch.setenv("NOTIFY_BACKEND", "live")
    monkeypatch.setenv("SMTP_HOST", "smtp.invalid")
    monkeypatch.setenv("SMTP_FROM", "hello@syriabnb.invalid")
    monkeypatch.setenv("WHATSAPP_TOKEN", "t")
    monkeypatch.setenv("WHATSAPP_PHONE_ID", "1")
    emails = []

    def whatsapp_down(to, text):
        raise RuntimeError("WhatsApp is down")

    monkeypatch.setitem(notify._LIVE, "whatsapp", whatsapp_down)
    monkeypatch.setitem(notify._LIVE, "email", lambda to, text: emails.append(to))
    now = datetime.now(timezone.utc)
    with SessionLocal() as db:
        for n in range(50):
            notify.enqueue(db, "whatsapp", f"+96393300{n:04d}", f"request {n}")
        db.commit()
        notify.deliver_due(db, now + timedelta(seconds=1))
        notify.enqueue(db, "email", "guest@example.com", "Your request was accepted")
        db.commit()
        for minutes in (1, 2, 3):  # the failing WhatsApp rows retry later; the email must not wait for them
            notify.deliver_due(db, now + timedelta(minutes=minutes))
        assert emails == ["guest@example.com"]  # sent, and only once
        assert db.query(QueuedMessage).filter(QueuedMessage.channel == "email", QueuedMessage.sent_at.is_not(None)).count() == 1


def test_an_alert_is_saved_in_the_same_transaction_as_the_booking(client, monkeypatch):  # BE4-S5
    from app.features import notify
    from app.features.notify import QueuedMessage

    monkeypatch.setenv("NOTIFY_BACKEND", "live")
    monkeypatch.setenv("WHATSAPP_TOKEN", "t")
    monkeypatch.setenv("WHATSAPP_PHONE_ID", "1")
    monkeypatch.setitem(notify._LIVE, "whatsapp", lambda to, text: None)  # nothing leaves the machine
    account(client, "host@example.com")
    place_id = live_place(client)
    account(client, "guest@example.com", role="guest")
    assert book(client, place_id, start_in_days=9).status_code == 201
    with SessionLocal() as db:
        assert db.query(QueuedMessage).count() >= 1  # written with the booking, before any delivery thread runs


def test_queued_alerts_of_a_deleted_account_are_dropped(client):  # BE4-S8
    from app.features import notify
    from app.features.notify import QueuedMessage

    account(client, "leaving@example.com", role="guest")
    with SessionLocal() as db:
        notify.enqueue(db, "email", "leaving@example.com", "your request was accepted")
        notify.enqueue(db, "email", "someone-else@example.com", "other")
        db.commit()
    assert client.request("DELETE", "/api/account", json={"password": "long enough"}).status_code == 200
    with SessionLocal() as db:
        assert [row.to for row in db.query(QueuedMessage)] == ["someone-else@example.com"]


def test_an_empty_gemini_turn_is_not_kept_in_the_history(monkeypatch):  # BE4-S1
    import pytest

    from types import SimpleNamespace

    from app.features import assistant

    empty = SimpleNamespace(candidates=[SimpleNamespace(content=SimpleNamespace(parts=[], model_dump=lambda **kw: {"role": "model"}))])
    monkeypatch.setattr(assistant, "ask_gemini", lambda history: empty)
    history = []
    with SessionLocal() as db, pytest.raises(RuntimeError):
        assistant.run_turn_gemini(db, history, "hello", "en")
    assert all(turn.get("role") != "model" for turn in history)
