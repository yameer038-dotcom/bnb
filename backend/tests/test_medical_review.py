"""The doctor's side of medical reports: assigning doctors, who sees what, answers and alerts."""

from datetime import datetime, timedelta

import pytest
from sqlalchemy import select

from app.clock import syria_today
from app.db import SessionLocal
from app.features import medical_review, notify, trust
from app.features.medical_files import MedicalAccessLog, MedicalFile
from app.features.medical_review import MedicalDoctor, MedicalDoctorInvite, is_doctor_of
from app.features.medical_trips import MedicalTrip
from app.models import User
from tests.helpers import account, admin, sign_in

ADMIN, PATIENT, DOCTOR, OTHER, STRANGER = ("admin@example.com", "rana@example.com", "dr@example.com",
                                           "dr.other@example.com", "sami@example.com")
PROCEDURE = "dental_implants"
PDF = b"%PDF-1.4 test report"
DOCTORS = "/api/admin/medical/doctors"
ANSWER = {"decision": "suitable", "note": "Bring the older X-ray.", "price_estimate": 500}


def request(client, clinic_id, start_in_days=20):
    body = {"clinic_id": clinic_id, "procedure": PROCEDURE, "start": str(syria_today() + timedelta(days=start_in_days)),
            "guests": 1, "airport": "damascus", "phone": "+963944123456"}
    response = client.post("/api/medical/trips", json=body)
    assert response.status_code == 201
    return response.json()["reference"]


def assign(client, email, clinic_id):
    """Link a doctor directly (the invite link has its own tests); stays signed in as the admin."""
    with SessionLocal() as db:
        user_id = db.scalar(select(User.id).where(User.email == email.strip().lower()))
        if not is_doctor_of(db, user_id, clinic_id):
            db.add(MedicalDoctor(user_id=user_id, clinic_id=clinic_id))
            db.commit()
    sign_in(client, ADMIN)
    return next(r for r in client.get(DOCTORS).json() if r["email"] == email.strip().lower() and r["clinic_id"] == clinic_id)


@pytest.fixture
def world(client):
    """An admin, a patient with a trip, a doctor of that clinic, a doctor of another clinic and a stranger."""
    admin(client)
    for email in (DOCTOR, OTHER, STRANGER, PATIENT):
        account(client, email, role="guest")
    clinics = client.get("/api/medical/clinics").json()
    ids = [c["id"] for c in clinics if any(p["key"] == PROCEDURE for p in c["procedures"])]
    reference = request(client, ids[0])
    assign(client, DOCTOR, ids[0])
    assign(client, OTHER, ids[1])
    sign_in(client, PATIENT)
    notify.outbox.clear()
    return client, reference, ids


def upload(client, reference):
    sign_in(client, PATIENT)
    response = client.post(f"/api/medical/trips/{reference}/files", params={"kind": "report", "name": "a.pdf", "consent": True},
                           content=PDF)
    assert response.status_code == 201, response.text
    return response.json()


def answer(client, reference, email=DOCTOR, **changes):
    """A doctor who has every file of the trip on the screen."""
    sign_in(client, email)
    with SessionLocal() as db:
        seen = list(db.scalars(select(MedicalFile.id).where(MedicalFile.trip_reference == reference)))
    return client.post(f"/api/medical/trips/{reference}/reviews", json={**ANSWER, "seen_files": seen, **changes})


def set_trip(reference, **values):
    with SessionLocal() as db:
        trip = db.get(MedicalTrip, reference)
        for key, value in values.items():
            setattr(trip, key, value)
        db.commit()


def sent():
    return [(m.channel, m.to) for m in notify.outbox]


def no_health_details(client, text):
    words = ["dental", "implant", "clinic", "medical", "doctor", "report", "x-ray", "طب", "عيادة", "أسنان"]
    for row in client.get("/api/medical/clinics").json():
        words += [*row["name"].values()]
    assert not [w for w in words if w.lower() in text.lower()]


# Admin


def test_the_admin_lists_and_removes_doctors(world):
    client, _, ids = world
    sign_in(client, ADMIN)
    rows = client.get(DOCTORS).json()
    assert {(r["email"], r["clinic_id"]) for r in rows} == {(DOCTOR, ids[0]), (OTHER, ids[1])}
    assert all(r["name"] and r["clinic_name"]["en"] for r in rows)
    again = next(r for r in rows if r["email"] == DOCTOR)
    with SessionLocal() as db:
        user_id = db.scalar(select(User.id).where(User.email == DOCTOR))
        assert is_doctor_of(db, user_id, ids[0]) and not is_doctor_of(db, user_id, ids[1])
        assert db.get(User, user_id).role == "guest"  # not a new role
    assert client.delete(f"{DOCTORS}/{again['id']}").status_code == 204
    assert client.delete(f"{DOCTORS}/{again['id']}").json()["detail"] == "not_a_doctor"
    with SessionLocal() as db:
        assert not is_doctor_of(db, user_id, ids[0])
    sign_in(client, DOCTOR)
    assert client.get("/api/medical/doctor/trips").json() == []


def invite(client, clinic_id, name="Dr. Rana"):
    sign_in(client, ADMIN)
    response = client.post(f"{DOCTORS}/invites", json={"clinic_id": clinic_id, "name": name})
    assert response.status_code == 201, response.text
    return response.json()


def use(client, token, email, action="/accept"):
    sign_in(client, email)
    return client.post(f"/api/medical/doctor/invite{action}", json={"token": token})


def test_an_email_address_alone_makes_nobody_a_doctor(world):
    client, _, ids = world
    sign_in(client, ADMIN)
    assert client.post(DOCTORS, json={"email": STRANGER, "clinic_id": ids[0]}).status_code in (404, 405)  # there is no such address now


def test_an_invite_link_makes_the_person_who_opens_it_a_doctor_once(world):
    client, _, ids = world
    made = invite(client, ids[0])
    assert len(made["token"]) > 30 and made["clinic_name"]["en"]
    listed = client.get(f"{DOCTORS}/invites").json()
    assert [r["name"] for r in listed] == ["Dr. Rana"] and "token" not in listed[0]
    with SessionLocal() as db:
        assert db.scalar(select(MedicalDoctorInvite.token_hash)) != made["token"]  # only the hash is stored
    assert use(client, made["token"], STRANGER, "").json() == {"clinic_name": made["clinic_name"]}  # reading does not use it up
    assert use(client, made["token"], STRANGER).status_code == 200
    assert client.get("/api/medical/doctor/me").json()["clinics"][0]["id"] == ids[0]
    again = use(client, made["token"], OTHER)
    assert (again.status_code, again.json()["detail"]) == (404, "invite_invalid")
    sign_in(client, ADMIN)
    assert client.get(f"{DOCTORS}/invites").json() == []


@pytest.mark.parametrize("how", ["expired", "withdrawn", "made_up"])
def test_a_dead_invite_link_does_nothing(world, how):
    client, _, ids = world
    made = invite(client, ids[0])
    if how == "expired":
        with SessionLocal() as db:
            db.query(MedicalDoctorInvite).one().expires_at = datetime(2000, 1, 1)
            db.commit()
        assert client.get(f"{DOCTORS}/invites").json() == []
    if how == "withdrawn":
        assert client.delete(f"{DOCTORS}/invites/{made['id']}").status_code == 204
    token = "x" * 43 if how == "made_up" else made["token"]
    for action in ("", "/accept"):
        response = use(client, token, STRANGER, action)
        assert (response.status_code, response.json()["detail"]) == (404, "invite_invalid")
    assert client.get("/api/medical/doctor/me").json() == {"clinics": []}


def test_an_invite_needs_sign_in_and_a_real_clinic(world):
    client, _, ids = world
    made = invite(client, ids[0])
    bad = client.post(f"{DOCTORS}/invites", json={"clinic_id": "clinic-none", "name": "x"})
    assert (bad.status_code, bad.json()["detail"]) == (404, "clinic_not_found")
    assert client.post(f"{DOCTORS}/invites", json={"clinic_id": ids[0], "name": "   "}).status_code == 422
    client.cookies.clear()
    assert client.post("/api/medical/doctor/invite/accept", json={"token": made["token"]}).status_code == 401


def test_only_admins_manage_doctors(world):
    client, _, ids = world
    for email, status in ((None, 401), (DOCTOR, 403), (PATIENT, 403)):
        client.cookies.clear()
        if email:
            sign_in(client, email)
        assert client.get(DOCTORS).status_code == status
        assert client.post(f"{DOCTORS}/invites", json={"clinic_id": ids[0], "name": "x"}).status_code == status
        assert client.get(f"{DOCTORS}/invites").status_code == status
        assert client.delete(f"{DOCTORS}/invites/1").status_code == status
        assert client.delete(f"{DOCTORS}/1").status_code == status


# The doctor's screen


def test_me_lists_the_doctors_clinics(world):
    client, _, ids = world
    client.cookies.clear()
    assert client.get("/api/medical/doctor/me").status_code == 401
    assert client.get("/api/medical/doctor/trips").status_code == 401
    sign_in(client, PATIENT)
    assert client.get("/api/medical/doctor/me").json() == {"clinics": []}
    assert client.get("/api/medical/doctor/trips").json() == []
    sign_in(client, DOCTOR)
    clinics = client.get("/api/medical/doctor/me").json()["clinics"]
    assert [c["id"] for c in clinics] == [ids[0]] and clinics[0]["name"]["ar"]


def test_a_doctor_sees_only_their_clinics_open_trips_without_contacts(world):
    client, reference, _ = world
    upload(client, reference)
    sign_in(client, DOCTOR)
    response = client.get("/api/medical/doctor/trips")
    assert response.headers["cache-control"] == "no-store"
    [row] = response.json()
    assert set(row) == {"asked", "reference", "status", "procedure", "procedure_name", "clinic_name", "start", "end", "guests",
                        "patient_name", "files", "review", "awaiting"}
    assert (row["reference"], row["files"], row["review"], row["patient_name"]) == (reference, 1, None, "rana")
    assert PATIENT not in response.text and "944123456" not in response.text
    sign_in(client, OTHER)
    assert client.get("/api/medical/doctor/trips").json() == []


@pytest.mark.parametrize("values", [
    {"status": "cancelled"},
    {"status": "declined"},
    {"start_date": syria_today() - timedelta(days=9), "end_date": syria_today() - timedelta(days=1)},
])
def test_closed_and_past_trips_leave_the_doctors_list(world, values):
    client, reference, _ = world
    set_trip(reference, **values)
    sign_in(client, DOCTOR)
    assert client.get("/api/medical/doctor/trips").json() == []


# Answers


def test_an_answer_is_read_by_the_patient_without_the_doctors_identity(world):
    client, reference, _ = world
    created = answer(client, reference, note="  Bring the older X-ray.  ")
    assert created.status_code == 201
    assert answer(client, reference, decision="more_info", note="", price_estimate=None).status_code == 201
    sign_in(client, PATIENT)
    response = client.get(f"/api/medical/trips/{reference}/reviews")
    newest, first = response.json()
    assert set(newest) == {"decision", "note", "price_estimate", "created_at"}
    assert (newest["decision"], newest["price_estimate"]) == ("more_info", None)
    assert (first["note"], first["price_estimate"]) == ("Bring the older X-ray.", 500)
    assert DOCTOR not in response.text and response.headers["cache-control"] == "no-store"
    assert client.get("/api/medical/trips").json()[0]["status"] == "requested"  # the admin still confirms
    for email in (DOCTOR, ADMIN):
        sign_in(client, email)
        assert len(client.get(f"/api/medical/trips/{reference}/reviews").json()) == 2
    sign_in(client, DOCTOR)
    assert client.get("/api/medical/doctor/trips").json()[0]["review"]["decision"] == "more_info"
    with SessionLocal() as db:
        rows = db.scalars(select(MedicalAccessLog).where(MedicalAccessLog.action == "review")).all()
        doctor = db.scalar(select(User.id).where(User.email == DOCTOR))
        assert [(r.trip_reference, r.user_id, r.file_id) for r in rows] == [(reference, doctor, None)] * 2


def test_who_may_read_and_answer(world):
    client, reference, _ = world
    url = f"/api/medical/trips/{reference}/reviews"
    client.cookies.clear()
    assert client.get(url).status_code == 401 and client.post(url, json=ANSWER).status_code == 401
    for email in (STRANGER, OTHER):  # as if there were no such trip
        sign_in(client, email)
        for response in (client.get(url), client.post(url, json=ANSWER)):
            assert (response.status_code, response.json()["detail"]) == (404, "request_not_found")
    for email in (PATIENT, ADMIN):
        response = answer(client, reference, email)
        assert (response.status_code, response.json()["detail"]) == (403, "not_a_doctor")
    assert answer(client, "MED-NOPE").status_code == 404


def test_nobody_answers_their_own_trip(world):
    client, reference, ids = world
    assign(client, PATIENT, ids[0])
    assert answer(client, reference, PATIENT).json()["detail"] == "not_a_doctor"
    assert client.get("/api/medical/doctor/trips").json() == []  # nor is it in their list
    sign_in(client, DOCTOR)
    assert [r["reference"] for r in client.get("/api/medical/doctor/trips").json()] == [reference]


@pytest.mark.parametrize("status, expected", [("confirmed", 201), ("declined", 404), ("cancelled", 404)])
def test_answers_only_while_the_trip_is_open(world, status, expected):
    client, reference, _ = world
    set_trip(reference, status=status)
    response = answer(client, reference)
    assert response.status_code == expected
    if expected == 404:  # a closed trip is no longer the doctor's to see
        assert response.json()["detail"] == "request_not_found"


@pytest.mark.parametrize("changes", [
    {"decision": "yes"}, {"note": "x" * 1001}, {"price_estimate": 0}, {"price_estimate": 100_001},
    {"price_estimate": 1.5}, {"price_estimate": True},
])
def test_a_bad_answer_is_refused(world, changes):
    client, reference, _ = world
    assert answer(client, reference, **changes).status_code == 422
    assert client.get(f"/api/medical/trips/{reference}/reviews").json() == []


@pytest.mark.parametrize("values", [
    {"status": "cancelled"},
    {"end_date": syria_today() - timedelta(days=1)},
])
def test_a_closed_or_past_trip_takes_no_answer(world, values):
    client, reference, ids = world
    assign(client, ADMIN, ids[0])  # an admin who is also a doctor still reaches the trip, and is told it is closed
    set_trip(reference, **values)
    response = answer(client, reference, ADMIN)
    assert (response.status_code, response.json()["detail"]) == (409, "trip_closed")
    assert answer(client, reference).json()["detail"] == "request_not_found"
    assert client.get(f"/api/medical/trips/{reference}/reviews").status_code == 404
    sign_in(client, PATIENT)
    assert client.get(f"/api/medical/trips/{reference}/reviews").json() == []


@pytest.mark.parametrize("meanwhile, status, error", [
    ({"status": "cancelled"}, 409, "trip_closed"),
    (None, 404, "request_not_found"),
])
def test_the_trip_is_read_again_before_the_answer_is_saved(world, monkeypatch, meanwhile, status, error):
    client, reference, _ = world

    def change_under_us(*args, **kwargs):  # runs after the first check, before the lock
        with SessionLocal() as db:
            trip = db.get(MedicalTrip, reference)
            if meanwhile is None:
                db.delete(trip)
            else:
                trip.status = meanwhile["status"]
            db.commit()

    sign_in(client, DOCTOR)
    monkeypatch.setattr(medical_review, "require", change_under_us)
    response = client.post(f"/api/medical/trips/{reference}/reviews", json=ANSWER)
    assert (response.status_code, response.json()["detail"]) == (status, error)
    with SessionLocal() as db:
        assert db.scalars(select(medical_review.MedicalReview)).all() == []


def test_reading_reviews_and_the_doctors_list_is_logged(world):
    client, reference, _ = world
    with SessionLocal() as db:
        doctor, patient = (db.scalar(select(User.id).where(User.email == e)) for e in (DOCTOR, PATIENT))

    def views():
        with SessionLocal() as db:
            query = select(MedicalAccessLog).where(MedicalAccessLog.action == "view").order_by(MedicalAccessLog.id)
            return [(r.user_id, r.trip_reference, r.file_id) for r in db.scalars(query)]

    sign_in(client, DOCTOR)
    assert client.get("/api/medical/doctor/trips").status_code == 200
    assert views() == [(doctor, reference, None)]
    sign_in(client, PATIENT)
    assert client.get(f"/api/medical/trips/{reference}/reviews").status_code == 200
    assert views() == [(doctor, reference, None), (patient, reference, None)]


def awaiting(client):
    sign_in(client, DOCTOR)
    return client.get("/api/medical/doctor/trips").json()[0]["awaiting"]


def test_a_file_after_a_request_for_more_alerts_once_and_the_case_waits_again(world):
    client, reference, _ = world
    assert awaiting(client) is True  # no answer yet
    old = upload(client, reference)
    assert answer(client, reference, decision="more_info").status_code == 201
    assert awaiting(client) is False
    notify.outbox.clear()
    sign_in(client, PATIENT)  # removing an old file is not news
    assert client.delete(f"/api/medical/trips/{reference}/files/{old['id']}").status_code == 204
    new = upload(client, reference)
    assert sent() == [("email", DOCTOR)] and reference in notify.outbox[0].text
    no_health_details(client, notify.outbox[0].text)
    assert awaiting(client) is True
    notify.outbox.clear()
    upload(client, reference)
    assert client.delete(f"/api/medical/trips/{reference}/files/{new['id']}").status_code == 204
    upload(client, reference)
    assert notify.outbox == []  # once per question
    assert answer(client, reference, decision="more_info", note="And one more.").status_code == 201
    assert awaiting(client) is False
    notify.outbox.clear()
    upload(client, reference)
    assert sent() == [("email", DOCTOR)]  # a new question, a new alert


def test_a_file_after_a_final_answer_waits_without_an_alert(world):
    client, reference, _ = world
    upload(client, reference)
    assert answer(client, reference).status_code == 201
    notify.outbox.clear()
    upload(client, reference)
    assert notify.outbox == [] and awaiting(client) is True


def test_the_same_answer_sent_twice_is_saved_once(world):
    client, reference, ids = world
    first = answer(client, reference)
    notify.outbox.clear()
    again = answer(client, reference, note=f" {ANSWER['note']} ")
    assert (again.status_code, again.json()) == (201, first.json())
    assert notify.outbox == []
    assert len(client.get(f"/api/medical/trips/{reference}/reviews").json()) == 1
    assert answer(client, reference, price_estimate=600).status_code == 201  # a change is a new answer
    assign(client, OTHER, ids[0])
    assert answer(client, reference, OTHER, price_estimate=600).status_code == 201  # another doctor's own answer
    assert len(client.get(f"/api/medical/trips/{reference}/reviews").json()) == 3
    upload(client, reference)
    notify.outbox.clear()
    assert answer(client, reference, OTHER, price_estimate=600).status_code == 201  # said again after seeing a new file
    assert len(client.get(f"/api/medical/trips/{reference}/reviews").json()) == 4
    assert sent() == [("email", PATIENT)]


# Alerts


def test_the_clinics_doctors_hear_of_the_first_file_only(world):
    client, reference, _ = world
    first = upload(client, reference)
    assert sent() == [("email", DOCTOR)]
    assert reference in notify.outbox[0].text
    no_health_details(client, notify.outbox[0].text)
    notify.outbox.clear()
    second = upload(client, reference)
    assert notify.outbox == []
    for row in (first, second):  # removing everything and adding again is not a first upload
        assert client.delete(f"/api/medical/trips/{reference}/files/{row['id']}").status_code == 204
    upload(client, reference)
    assert notify.outbox == []


def test_the_patient_hears_of_an_answer(world):
    client, reference, _ = world
    assert answer(client, reference).status_code == 201
    assert sent() == [("email", PATIENT)]
    assert reference in notify.outbox[0].text and ANSWER["note"] not in notify.outbox[0].text
    no_health_details(client, notify.outbox[0].text)
    notify.outbox.clear()
    assert answer(client, reference, PATIENT).status_code == 403
    assert notify.outbox == []


def test_with_a_real_provider_the_alerts_go_through_the_queue(world, monkeypatch):
    client, reference, _ = world
    delivered = []
    monkeypatch.setenv("NOTIFY_BACKEND", "live")
    monkeypatch.setitem(notify._LIVE, "email", lambda to, text: delivered.append((to, text)))

    def wait():
        for sender in list(trust._senders):
            sender.join(timeout=15)

    upload(client, reference)
    wait()
    assert [to for to, _ in delivered] == [DOCTOR]
    delivered.clear()
    assert answer(client, reference).status_code == 201
    wait()
    assert [to for to, _ in delivered] == [PATIENT] and reference in delivered[0][1]
