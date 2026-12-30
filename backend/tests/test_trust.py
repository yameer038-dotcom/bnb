"""Phone checks, password reset, login protection and alerts (app/features/trust.py)."""

import re
from datetime import timedelta

import pytest

from app.db import SessionLocal
from app.features import notify
from app.features.trust import LoginFailure, OneTimeCode, normalize_phone
from app.models import AuthSession, User
from tests.helpers import account, book, live_place, sign_in

PHONE = "+963912345678"


@pytest.fixture(autouse=True)
def empty_outbox():
    notify.outbox.clear()
    yield
    notify.outbox.clear()


def last_code(to=None):
    message = [m for m in notify.outbox if to is None or m.to == to][-1]
    return re.search(r"\b(\d{6})\b", message.text).group(1)


def set_phone(client, phone=PHONE):
    return client.put("/api/account/phone", json={"phone": phone})


def send_code(client, channel="whatsapp"):
    return client.post("/api/account/phone/code", json={"channel": channel})


def verify(client, code):
    return client.post("/api/account/phone/verify", json={"code": code})


def shift_codes(**delta):
    """Move every stored code back in time."""
    with SessionLocal() as db:
        for code in db.query(OneTimeCode):
            code.created_at -= timedelta(**delta)
            code.expires_at -= timedelta(**delta)
        db.commit()


# Phone numbers

@pytest.mark.parametrize("raw, clean", [
    ("0912345678", PHONE),
    ("0912 345 678", PHONE),
    ("+963 912-345-678", PHONE),
    ("00963912345678", PHONE),
    ("963912345678", PHONE),
    ("+4915112345678", "+4915112345678"),
])
def test_phone_numbers_are_stored_in_e164(raw, clean):
    assert normalize_phone(raw) == clean


@pytest.mark.parametrize("raw", ["", "12345", "0112345678", "+96311234567", "091234567", "phone", "+0123456789"])
def test_bad_phone_numbers_are_refused(raw):
    assert normalize_phone(raw) is None


def test_account_shows_name_email_and_phone(client):
    assert client.get("/api/account").status_code == 401
    account(client, "rana@example.com", role="guest")
    body = client.get("/api/account").json()
    assert body == {"name": "rana", "email": "rana@example.com", "role": "guest", "phone": None, "phone_verified": False}

    response = set_phone(client, "0912 345 678")
    assert response.json()["phone"] == PHONE and response.json()["phone_verified"] is False
    bad = set_phone(client, "12")
    assert (bad.status_code, bad.json()["detail"]) == (400, "bad_phone")


def test_code_by_whatsapp_or_sms_verifies_the_phone(client):
    account(client, "rana@example.com", role="guest")
    assert send_code(client).json()["detail"] == "no_phone"
    set_phone(client, "0912345678")

    assert send_code(client).status_code == 200
    assert (notify.outbox[-1].channel, notify.outbox[-1].to) == ("whatsapp", PHONE)
    assert send_code(client, "sms").status_code == 200
    assert notify.outbox[-1].channel == "sms"
    assert send_code(client, "email").status_code == 422

    # Only the newest code counts.
    assert verify(client, last_code()).json()["phone_verified"] is True
    assert client.get("/api/account").json()["phone_verified"] is True


def test_only_a_hash_of_the_code_is_stored(client):
    account(client, "rana@example.com", role="guest")
    set_phone(client)
    send_code(client)
    code = last_code()
    with SessionLocal() as db:
        stored = db.query(OneTimeCode).one()
        assert code not in stored.code_hash and stored.target == PHONE


def test_wrong_code_and_five_tries(client):
    account(client, "rana@example.com", role="guest")
    set_phone(client)
    assert verify(client, "123456").json()["detail"] == "no_code"
    send_code(client)
    code = last_code()
    wrong = "000000" if code != "000000" else "111111"
    for _ in range(5):
        response = verify(client, wrong)
        assert (response.status_code, response.json()["detail"]) == (400, "bad_code")
    # The right code no longer works after five wrong tries.
    response = verify(client, code)
    assert (response.status_code, response.json()["detail"]) == (400, "too_many_tries")
    assert client.get("/api/account").json()["phone_verified"] is False


def test_code_expires_after_ten_minutes(client):
    account(client, "rana@example.com", role="guest")
    set_phone(client)
    send_code(client)
    shift_codes(minutes=10, seconds=1)
    response = verify(client, last_code())
    assert (response.status_code, response.json()["detail"]) == (400, "code_expired")


def test_three_codes_per_phone_per_hour(client):
    account(client, "rana@example.com", role="guest")
    set_phone(client)
    for _ in range(3):
        assert send_code(client).status_code == 200
    response = send_code(client)
    assert (response.status_code, response.json()["detail"]) == (429, "too_many_codes")
    assert len(notify.outbox) == 3

    # The limit is per phone, even across accounts.
    account(client, "other@example.com", role="guest")
    set_phone(client)
    assert send_code(client).status_code == 429

    shift_codes(minutes=61)
    assert send_code(client).status_code == 200


def test_changing_the_phone_clears_verification(client):
    account(client, "rana@example.com", role="guest")
    set_phone(client)
    send_code(client)
    verify(client, last_code())
    # Saving the same number again keeps it verified.
    assert set_phone(client, "0912345678").json()["phone_verified"] is True
    changed = set_phone(client, "0933333333").json()
    assert changed == changed | {"phone": "+963933333333", "phone_verified": False}


def test_a_code_sent_to_an_old_number_does_not_verify_a_new_one(client):
    account(client, "rana@example.com", role="guest")
    set_phone(client)
    send_code(client)
    code = last_code()
    set_phone(client, "0933333333")
    assert verify(client, code).json()["detail"] == "no_code"


def test_a_phone_verified_by_someone_else_is_taken(client):
    account(client, "one@example.com", role="guest")
    set_phone(client)
    send_code(client)
    verify(client, last_code())
    account(client, "two@example.com", role="guest")
    response = set_phone(client)
    assert (response.status_code, response.json()["detail"]) == (409, "phone_taken")


# Publishing

def test_publishing_needs_a_verified_phone(client):
    account(client, "host@example.com", verified=False)
    body = {"type": "farm", "city": "hama", "name": {"en": "Farm"}, "price": 50, "max_guests": 6}
    place = client.post("/api/host/places", json=body).json()
    url = f"/api/host/places/{place['id']}/publish"
    response = client.post(url)
    assert (response.status_code, response.json()["detail"]) == (400, "phone_not_verified")

    set_phone(client)
    send_code(client)
    verify(client, last_code())
    # A verified phone is one step; the verified tick is needed too (tests/test_verification.py).
    assert client.post(url).json()["detail"] == "not_verified"
    from tests.helpers import give_tick

    give_tick("host@example.com")
    assert client.post(url).json()["status"] == "live"


# Password reset

def forgot(client, email):
    return client.post("/api/auth/forgot", json={"email": email})


def reset(client, email, code, password="brand new pass"):
    return client.post("/api/auth/reset", json={"email": email, "code": code, "password": password})


def test_forgot_password_never_reveals_whether_the_email_exists(client):
    account(client, "rana@example.com", role="guest")
    known = forgot(client, "Rana@Example.com")
    unknown = forgot(client, "nobody@example.com")
    assert known.status_code == unknown.status_code == 200
    assert known.json() == unknown.json()
    assert [(m.channel, m.to) for m in notify.outbox] == [("email", "rana@example.com")]

    # A wrong code looks the same for a real and a made-up email.
    assert reset(client, "nobody@example.com", "123456").json() == reset(client, "rana@example.com", "000000").json()
    assert forgot(client, "not an email").json() == known.json()


def test_reset_code_also_goes_by_whatsapp_when_the_phone_is_verified(client):
    account(client, "rana@example.com", role="guest")
    set_phone(client)
    send_code(client)
    verify(client, last_code())
    notify.outbox.clear()
    forgot(client, "rana@example.com")
    assert sorted((m.channel, m.to) for m in notify.outbox) == [("email", "rana@example.com"), ("whatsapp", PHONE)]
    assert last_code("rana@example.com") == last_code(PHONE)


def test_reset_sets_the_password_and_ends_all_sessions(client):
    account(client, "rana@example.com", role="guest")
    sign_in(client, "rana@example.com")  # a second session
    forgot(client, "rana@example.com")
    code = last_code()

    short = reset(client, "rana@example.com", code, "short")
    assert short.status_code == 422
    assert reset(client, "rana@example.com", code).status_code == 200
    with SessionLocal() as db:
        assert db.query(AuthSession).count() == 0
    assert client.get("/api/auth/me").status_code == 401

    assert client.post("/api/auth/login", json={"email": "rana@example.com", "password": "long enough"}).status_code == 401
    assert client.post("/api/auth/login", json={"email": "rana@example.com", "password": "brand new pass"}).status_code == 200
    # A code works once.
    assert reset(client, "rana@example.com", code).status_code == 400


def test_reset_code_expires_after_fifteen_minutes(client):
    account(client, "rana@example.com", role="guest")
    forgot(client, "rana@example.com")
    shift_codes(minutes=14)
    code = last_code()
    response = reset(client, "rana@example.com", code)
    assert response.status_code == 200

    forgot(client, "rana@example.com")
    shift_codes(minutes=15, seconds=1)
    response = reset(client, "rana@example.com", last_code(), "another new pass")
    assert (response.status_code, response.json()["detail"]) == (400, "bad_code")


def test_reset_code_allows_five_tries(client):
    account(client, "rana@example.com", role="guest")
    forgot(client, "rana@example.com")
    code = last_code()
    wrong = "000000" if code != "000000" else "111111"
    for _ in range(5):
        assert reset(client, "rana@example.com", wrong).status_code == 400
    assert reset(client, "rana@example.com", code).status_code == 400


def test_reset_codes_are_limited_quietly(client):
    account(client, "rana@example.com", role="guest")
    responses = [forgot(client, "rana@example.com") for _ in range(4)]
    assert {r.status_code for r in responses} == {200}
    assert len(notify.outbox) == 3


# Login protection

def login(client, password):
    return client.post("/api/auth/login", json={"email": "rana@example.com", "password": password})


def test_five_failed_logins_lock_the_email_for_fifteen_minutes(client):
    account(client, "rana@example.com", role="guest")
    client.cookies.clear()
    for _ in range(5):
        assert login(client, "wrong password").status_code == 401
    response = login(client, "long enough")
    assert (response.status_code, response.json()["detail"]) == (429, "too_many_attempts")
    # Also with different capitals or spaces in the email.
    assert client.post("/api/auth/login", json={"email": " RANA@example.com", "password": "long enough"}).status_code == 429

    with SessionLocal() as db:
        for failure in db.query(LoginFailure):
            failure.at -= timedelta(minutes=15, seconds=1)
        db.commit()
    assert login(client, "long enough").status_code == 200


def test_failures_of_one_email_do_not_lock_another(client):
    account(client, "rana@example.com", role="guest")
    account(client, "sami@example.com", role="guest")
    for _ in range(5):
        login(client, "wrong password")
    assert client.post("/api/auth/login", json={"email": "sami@example.com", "password": "long enough"}).status_code == 200


def test_a_successful_login_clears_earlier_failures(client):
    account(client, "rana@example.com", role="guest")
    for _ in range(4):
        login(client, "wrong password")
    assert login(client, "long enough").status_code == 200
    for _ in range(4):
        login(client, "wrong password")
    assert login(client, "long enough").status_code == 200


# Alerts

def verified(client, phone):
    set_phone(client, phone)
    send_code(client)
    verify(client, last_code())
    notify.outbox.clear()


def test_host_hears_about_a_new_request_and_guest_about_the_answer(client):
    account(client, "host@example.com")
    place_id = live_place(client)
    host_phone = client.get("/api/account").json()["phone"]
    account(client, "guest@example.com", role="guest")
    notify.outbox.clear()

    reference = book(client, place_id).json()["reference"]
    [alert] = notify.outbox
    # The test host's phone is verified but Syrian, where WhatsApp alerts do not arrive: by email, in English and Arabic.
    assert host_phone.startswith("+963") and (alert.channel, alert.to) == ("email", "host@example.com")
    assert reference in alert.text and "Test farm" in alert.text and "طلب حجز جديد" in alert.text

    sign_in(client, "host@example.com")
    notify.outbox.clear()
    client.post(f"/api/host/requests/{reference}/accept")
    [answer] = notify.outbox
    assert (answer.channel, answer.to) == ("email", "guest@example.com")
    assert "accepted" in answer.text and "قبول" in answer.text


@pytest.mark.parametrize("phone,expected", [("0944444444", ("email", "guest@example.com")), ("+4915112345678", ("whatsapp", "+4915112345678"))])
def test_a_verified_guest_hears_by_whatsapp_abroad_and_by_email_on_a_syrian_number(client, phone, expected):
    account(client, "host@example.com")
    place_id = live_place(client)
    account(client, "guest@example.com", role="guest")
    verified(client, phone)
    reference = book(client, place_id).json()["reference"]
    sign_in(client, "host@example.com")
    notify.outbox.clear()
    client.post(f"/api/host/requests/{reference}/decline")
    [answer] = notify.outbox
    assert (answer.channel, answer.to) == expected
    assert "declined" in answer.text and "رفض" in answer.text


def test_host_without_a_verified_phone_hears_by_email_and_failed_actions_send_nothing(client):
    account(client, "host@example.com")
    place_id = live_place(client)
    with SessionLocal() as db:
        db.query(User).filter(User.email == "host@example.com").one().phone_verified = False
        db.commit()
    account(client, "guest@example.com", role="guest")
    notify.outbox.clear()
    reference = book(client, place_id).json()["reference"]
    assert [(m.channel, m.to) for m in notify.outbox] == [("email", "host@example.com")]

    # Refused actions send nothing.
    account(client, "other@example.com")
    notify.outbox.clear()
    assert client.post(f"/api/host/requests/{reference}/accept").status_code == 403
    sign_in(client, "host@example.com")
    assert client.post(f"/api/host/requests/{reference}/accept").status_code == 200
    notify.outbox.clear()  # the guest is told about the accept; a refused decline tells nobody
    assert client.post(f"/api/host/requests/{reference}/decline").status_code == 409
    assert notify.outbox == []


def test_booking_an_example_place_without_a_host_sends_nothing(client):
    account(client, "guest@example.com", role="guest")
    assert book(client, "courtyard-house").status_code == 201
    assert notify.outbox == []
