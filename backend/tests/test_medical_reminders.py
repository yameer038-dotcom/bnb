"""Reminders go once, to the right person, without health words; missing documents are noticed; a quote can be drafted."""

from datetime import datetime, timedelta, timezone

from app.db import SessionLocal
from app.features import medical_reminders, notify
from tests.helpers import sign_in
from tests.test_medical_care import move, quote, url
from tests.test_medical_review import ADMIN, DOCTOR, PATIENT, STRANGER, answer, upload, world  # noqa: F401

RUN = "/api/admin/medical/reminders"


def later(days=0):
    with SessionLocal() as db:
        return medical_reminders.send_due(db, datetime.now(timezone.utc) + timedelta(days=days))


def kinds(sent):
    return sorted(s["kind"] for s in sent)


def test_each_reminder_goes_once_and_says_nothing_about_health(world):  # noqa: F811
    client, reference, _ = world
    assert later() == []  # asked for a moment ago: nothing is late yet
    notify.outbox.clear()
    assert kinds(later(3)) == ["clinic_quote", "documents"]
    assert {m.to for m in notify.outbox} == {DOCTOR, PATIENT}
    assert all(reference in m.text and "implant" not in m.text.lower() and "زراعة" not in m.text for m in notify.outbox)
    assert later(3) == []


def test_documents_are_missing_until_they_arrive_and_again_when_the_doctor_asks(world):  # noqa: F811
    client, reference, _ = world
    sign_in(client, PATIENT)
    assert client.get(url(reference, "/care")).json()["documents"] == "none"
    sign_in(client, DOCTOR)
    assert [r["reference"] for r in client.get("/api/medical/doctor/worklist").json()["needs_documents"]] == [reference]
    upload(client, reference)
    assert client.get(url(reference, "/care")).json()["documents"] == ""
    assert answer(client, reference, decision="more_info", note="An X-ray, please.").status_code == 201
    sign_in(client, PATIENT)
    assert client.get(url(reference, "/care")).json()["documents"] == "asked"
    assert any(k.startswith("documents_") for k in kinds(later(2)))
    upload(client, reference)
    assert client.get(url(reference, "/care")).json()["documents"] == ""


def test_arrival_quote_running_out_and_the_missing_record(world):  # noqa: F811
    client, reference, _ = world
    sign_in(client, DOCTOR)
    client.post(url(reference, "/quotes"), json=quote(valid_until=str(medical_reminders.syria_today() + timedelta(days=2))))
    move(reference, start_in=2)
    assert {"arrival", "quote_1"} <= set(kinds(later()))
    move(reference, start_in=-9, days=4)  # it ended five days ago
    assert {"clinic_record", "followup_week1"} - set(kinds(later())) <= {"followup_week1"}


def test_only_an_admin_sends_and_reads_them(world):  # noqa: F811
    client, reference, _ = world
    sign_in(client, STRANGER)
    assert client.post(f"{RUN}/run").status_code == 403
    sign_in(client, ADMIN)
    assert client.post(f"{RUN}/run").json() == {"sent": 0}
    found = client.get(RUN).json()
    assert [w["reference"] for w in found["waiting"]] == [reference]


def test_the_draft_starts_from_the_price_the_patient_saw_and_copies_the_clinics_wording(world):  # noqa: F811
    client, reference, _ = world
    sign_in(client, PATIENT)
    assert client.get(url(reference, "/quotes/draft")).status_code == 403
    sign_in(client, DOCTOR)
    first = client.get(url(reference, "/quotes/draft")).json()
    assert first["source"] == "price_list" and first["lines"][0]["amount"] == 450 and first["lines"][0]["label"]["en"] == "Dental implants"
    assert first["complications"] == ""  # the app invents no promise
    client.post(url(reference, "/quotes"), json=quote())
    again = client.get(url(reference, "/quotes/draft")).json()
    assert again["source"] == "this_trip" and len(again["lines"]) == 2 and again["complications"] == quote()["complications"]
