"""The fixed quote, the take-home record, follow-ups, complaints, reviews from real trips and the doctor's work list."""

from datetime import timedelta

import pytest
from sqlalchemy import select

from app.clock import syria_today
from app.db import SessionLocal
from app.features import medical_care
from app.features.medical_trips import MedicalTrip
from tests.helpers import account, admin, sign_in
from tests.test_medical_review import ADMIN, DOCTOR, OTHER, PATIENT, STRANGER, world  # noqa: F401


def quote(**changes):
    return {"lines": [{"label": "Implant", "amount": 450}, {"label": "Crown", "amount": 150}], "included": "X-ray", "excluded": "bone graft",
            "complications": "A failed implant is replaced free within one year.", "valid_until": str(syria_today() + timedelta(days=14)), **changes}


def url(reference, tail=""):
    return f"/api/medical/trips/{reference}{tail}"


def move(reference, start_in, days=4, status="confirmed"):
    with SessionLocal() as db:
        trip = db.get(MedicalTrip, reference)
        trip.start_date = syria_today() + timedelta(days=start_in)
        trip.end_date = trip.start_date + timedelta(days=days)
        trip.status = status
        db.commit()


def test_the_quote_adds_up_never_changes_and_the_newest_is_accepted(world):  # noqa: F811
    client, reference, _ = world
    sign_in(client, DOCTOR)
    first = client.post(url(reference, "/quotes"), json=quote())
    assert first.status_code == 201 and (first.json()["total"], first.json()["version"]) == (600, 1)
    sign_in(client, PATIENT)
    assert client.get(url(reference, "/care")).json()["quote"]["total"] == 600
    sign_in(client, DOCTOR)
    client.post(url(reference, "/quotes"), json=quote(lines=[{"label": "Implant", "amount": 700}]))
    sign_in(client, PATIENT)
    assert client.post(url(reference, "/quotes/accept"), json={"version": 1}).json()["detail"] == "quote_changed"
    accepted = client.post(url(reference, "/quotes/accept"), json={"version": 2}).json()
    assert accepted["accepted"] and accepted["total"] == 700 and not accepted["expired"]


@pytest.mark.parametrize("bad", [{"lines": []}, {"lines": [{"label": "x", "amount": -1}]}, {"complications": "none"}, {"complications": " " * 20},
                                 {"valid_until": str(syria_today() - timedelta(days=1))}, {"valid_until": str(syria_today() + timedelta(days=400))}])
def test_a_bad_quote_is_refused(world, bad):  # noqa: F811
    client, reference, _ = world
    sign_in(client, DOCTOR)
    assert client.post(url(reference, "/quotes"), json=quote(**bad)).status_code == 422


def test_who_may_see_and_write(world):  # noqa: F811
    client, reference, _ = world
    for who in (OTHER, STRANGER):
        sign_in(client, who)
        assert client.get(url(reference, "/care")).status_code == 404
        assert client.post(url(reference, "/quotes"), json=quote()).status_code == 404
    sign_in(client, PATIENT)
    assert client.post(url(reference, "/quotes"), json=quote()).status_code == 403
    sign_in(client, DOCTOR)
    assert client.post(url(reference, "/quotes/accept"), json={"version": 1}).status_code == 403
    assert client.post(url(reference, "/complaints"), json={"text": "something long enough"}).status_code == 403
    client.cookies.clear()
    assert client.get(url(reference, "/care")).status_code == 401


def test_the_record_is_written_after_the_visit_starts_and_corrections_are_versions(world):  # noqa: F811
    client, reference, _ = world
    body = {"performed_on": str(syria_today() - timedelta(days=1)), "doctor_name": "Dr Test", "done": "One implant placed in position 36.",
            "materials": [{"name": "Implant", "maker": "Maker", "lot": "A123"}], "medicines": "", "instructions": "Soft food for a week."}
    sign_in(client, DOCTOR)
    assert client.post(url(reference, "/record"), json=body).json()["detail"] == "record_too_early"
    move(reference, -3)
    assert client.post(url(reference, "/record"), json=body).status_code == 201
    assert client.post(url(reference, "/record"), json={**body, "done": "Corrected: position 37."}).json()["version"] == 2
    sign_in(client, PATIENT)
    record = client.get(url(reference, "/care")).json()["record"]
    assert record["materials"][0]["lot"] == "A123" and record["done"].startswith("Corrected")
    sign_in(client, ADMIN)
    assert client.post(url(reference, "/record"), json=body).status_code == 403


def test_follow_ups_open_on_their_day_and_the_doctor_answers_after_the_trip(world):  # noqa: F811
    client, reference, _ = world
    move(reference, -40)  # the trip ended 36 days ago: one week and one month are due
    sign_in(client, PATIENT)
    steps = {m["milestone"]: m["open"] for m in client.get(url(reference, "/care")).json()["follow_ups"]}
    assert steps == {"week1": True, "month1": True, "month3": False, "month6": False, "month12": False}
    assert client.post(url(reference, "/follow-ups/month3"), json={"note": "too early"}).json()["detail"] == "not_yet"
    assert client.post(url(reference, "/follow-ups/week1"), json={"note": "All fine."}).status_code == 201
    assert client.post(url(reference, "/follow-ups/week1"), json={"note": "again"}).json()["detail"] == "not_yet"
    sign_in(client, DOCTOR)
    work = client.get("/api/medical/doctor/worklist").json()
    assert [r["reference"] for r in work["follow_ups"]] == [reference] and [r["reference"] for r in work["needs_record"]] == [reference]
    assert client.post(url(reference, "/follow-ups/week1/reply"), json={"note": "Good to hear."}).status_code == 200
    assert client.get("/api/medical/doctor/worklist").json()["follow_ups"] == []
    sign_in(client, PATIENT)
    assert client.get(url(reference, "/care")).json()["follow_ups"][0]["reply"] == "Good to hear."


def test_a_complaint_has_a_date_and_an_admin_answers(world):  # noqa: F811
    client, reference, _ = world
    sign_in(client, PATIENT)
    made = client.post(url(reference, "/complaints"), json={"text": "The price was not the one quoted."}).json()
    assert made["due_on"] == str(syria_today() + timedelta(days=5))
    assert client.get("/api/admin/medical/complaints").status_code == 403
    sign_in(client, ADMIN)
    row = client.get("/api/admin/medical/complaints").json()[0]
    assert row["status"] == "open" and not row["late"]
    assert client.post(f"/api/admin/medical/complaints/{row['id']}", json={"text": "We have refunded the difference."}).status_code == 200
    sign_in(client, PATIENT)
    assert client.get(url(reference, "/care")).json()["complaints"][0]["status"] == "answered"
    sign_in(client, DOCTOR)
    assert client.get(url(reference, "/care")).json()["complaints"] == [], "complaints go to the platform, not to the clinic's doctor"


def test_only_a_finished_trip_reviews_once_and_an_average_needs_five(world):  # noqa: F811
    client, reference, clinics = world
    sign_in(client, PATIENT)
    assert client.post(url(reference, "/review"), json={"stars": 5}).json()["detail"] == "not_yet"
    move(reference, -10)
    assert client.post(url(reference, "/review"), json={"stars": 4, "text": "Careful work."}).status_code == 201
    assert client.post(url(reference, "/review"), json={"stars": 1}).json()["detail"] == "already_reviewed"
    client.cookies.clear()
    shown = client.get(f"/api/medical/clinics/{clinics[0]}/reviews").json()
    assert shown == {"count": 1, "average": None, "needed": 4, "reviews": [{"stars": 4, "text": "Careful work."}]}
    with SessionLocal() as db:
        for n in range(4):
            db.add(medical_care.MedicalTripReview(trip_reference=f"MED-{n}", clinic_id=clinics[0], stars=5, created_on=syria_today()))
        db.commit()
    assert client.get(f"/api/medical/clinics/{clinics[0]}/reviews").json()["average"] == 4.8


def test_deleting_the_account_takes_the_care_with_it(world):  # noqa: F811
    client, reference, _ = world
    sign_in(client, DOCTOR)
    client.post(url(reference, "/quotes"), json=quote())
    sign_in(client, PATIENT)
    client.post(url(reference, "/complaints"), json={"text": "A question about the price."})
    export = client.get("/api/account/export").json()
    assert export["medical_quotes"][0]["total"] == 600 and export["medical_complaints"]
    move(reference, -30, status="cancelled")
    gone = client.request("DELETE", "/api/account", json={"password": "long enough"})
    assert gone.status_code in (200, 204), gone.text
    with SessionLocal() as db:
        for model in (medical_care.MedicalQuote, medical_care.MedicalComplaint):
            assert db.scalars(select(model)).all() == []
