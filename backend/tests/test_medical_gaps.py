"""Faults the file and review tests did not notice."""

import asyncio
import logging
import random
from datetime import timedelta
from io import BytesIO
from pathlib import Path
from urllib.parse import unquote

import pytest
from fastapi import HTTPException
from PIL import Image
from sqlalchemy.exc import IntegrityError

from app import ratelimit
from app.clock import syria_today
from app.db import SessionLocal
from app.features import medical_files, medical_review, notify, trust
from app.features.medical_files import MAX_BYTES, MedicalFile, medical_dir
from app.features.medical_review import MedicalDoctor
from app.features.medical_trips import MedicalTrip
from app.models import User
from tests.helpers import account, admin, sign_in
from tests.test_medical_files import (files_url, make_doctor, make_trip, picture, set_status, stored,
                                      upload)

DOCTORS = "/api/admin/medical/doctors"
ANSWER = {"decision": "suitable", "note": "ok", "price_estimate": 500}


@pytest.fixture(autouse=True)
def _empty_folder():
    for path in medical_dir().iterdir():
        path.unlink()


def reviews_url(ref):
    return f"/api/medical/trips/{ref}/reviews"


def user_id(email):
    with SessionLocal() as db:
        return db.query(User).filter(User.email == email).one().id


def count(model):
    with SessionLocal() as db:
        return db.query(model).count()


def clinic_of(ref):
    with SessionLocal() as db:
        return db.get(MedicalTrip, ref).clinic_id


# access


def test_a_host_is_a_stranger(client):
    ref = make_trip(client)
    file_id = upload(client, ref).json()["id"]
    account(client, "host@example.com")
    for url in (files_url(ref), files_url(ref, file_id), reviews_url(ref)):
        assert client.get(url).status_code == 404


def test_each_trip_lists_only_its_own_files_reviews_and_counts(client):
    first = make_trip(client)
    upload(client, first, name="first.pdf")
    make_doctor(client, first)
    assert client.post(reviews_url(first), json=ANSWER).status_code == 201
    second = make_trip(client, "second@example.com")
    assert client.get(files_url(second)).json() == [] and client.get(reviews_url(second)).json() == []
    upload(client, second)
    upload(client, second)
    sign_in(client, "doctor@example.com")
    rows = {r["reference"]: r["files"] for r in client.get("/api/medical/doctor/trips").json()}
    assert rows == {first: 1, second: 2}


def test_the_ten_files_are_per_trip(client):
    first = make_trip(client)
    for _ in range(10):
        assert upload(client, first).status_code == 201
    second = make_trip(client, "second@example.com")
    assert upload(client, second).status_code == 201


def test_an_admin_who_is_also_the_clinics_doctor_may_delete(client):
    ref = make_trip(client)
    file_id = upload(client, ref).json()["id"]
    admin(client)
    with SessionLocal() as db:
        db.add(MedicalDoctor(user_id=user_id("admin@example.com"), clinic_id=clinic_of(ref)))
        db.commit()
    assert client.delete(files_url(ref, file_id)).status_code == 204


# consent and limits


def test_consent_is_dated_at_the_upload(client):
    ref = make_trip(client)
    upload(client, ref)
    with SessionLocal() as db:
        row = db.query(MedicalFile).one()
        assert row.consent_at == row.created_at and row.consent_at.year >= 2025


def test_the_size_limit_is_ten_megabytes(client):
    assert MAX_BYTES == 10 * 1024 * 1024


def test_reading_stops_once_the_body_is_too_big(client, monkeypatch):
    ref = make_trip(client)
    sent = []

    class Body:
        headers = {}

        async def stream(self):
            for _ in range(40):
                sent.append(1)
                yield b"0" * (1024 * 1024)

    with SessionLocal() as db:
        user = db.query(User).filter(User.email == "patient@example.com").one()
        with pytest.raises(HTTPException) as error:
            asyncio.run(medical_files.upload_file(ref, Body(), "report", True, db, user))
    assert error.value.status_code == 413 and len(sent) == 11


def test_a_closed_trip_is_refused_before_the_body_is_read(client):
    ref = make_trip(client)
    set_status(ref, "cancelled")
    assert upload(client, ref, b"%PDF-" + b"0" * MAX_BYTES).json()["detail"] == "trip_closed"


@pytest.mark.parametrize("key, limit", [("user", 40), ("ip", 100)])
def test_uploads_are_rate_limited(client, key, limit):
    ref = make_trip(client)
    who = user_id("patient@example.com") if key == "user" else "testclient"
    for _ in range(limit - 1):
        assert ratelimit.allow(f"medical_upload:{key}", who, limit)
    if key == "ip":  # whatever address the app sees for the test client
        with ratelimit._lock:
            ratelimit._hits.clear()
        upload(client, ref)
        (name, who), = [k for k in ratelimit._hits if k[0] == "medical_upload:ip"]
        for _ in range(limit - 2):
            assert ratelimit.allow(name, who, limit)
    assert upload(client, ref).status_code == 201
    assert upload(client, ref).status_code == 429


def test_answers_are_rate_limited(client):
    ref = make_trip(client)
    make_doctor(client, ref)
    for _ in range(60):
        assert client.post(reviews_url(ref), json=ANSWER).status_code == 201
    assert client.post(reviews_url(ref), json=ANSWER).status_code == 429


def test_the_largest_note_and_price_are_accepted(client):
    ref = make_trip(client)
    make_doctor(client, ref)
    body = {**ANSWER, "note": "x" * 1000, "price_estimate": 100_000}
    assert client.post(reviews_url(ref), json=body).status_code == 201


def test_a_trip_that_ends_today_is_still_on_the_doctors_list(client):
    ref = make_trip(client)
    with SessionLocal() as db:
        trip = db.get(MedicalTrip, ref)
        trip.start_date, trip.end_date = syria_today() - timedelta(days=3), syria_today()
        db.commit()
    make_doctor(client, ref)
    assert [r["reference"] for r in client.get("/api/medical/doctor/trips").json()] == [ref]


# things that change while the file is arriving


def meanwhile(monkeypatch, change):
    """Run `change` after the early checks have passed and before the save."""
    real = medical_files._sniff

    def sniff(data):
        change()
        return real(data)

    monkeypatch.setattr(medical_files, "_sniff", sniff)


@pytest.mark.parametrize("what, status, detail", [
    ("cancelled", 409, "trip_closed"), ("gone", 404, "request_not_found"), ("account", 401, "sign_in"),
])
def test_what_changes_during_an_upload_is_noticed(client, monkeypatch, what, status, detail):
    ref = make_trip(client)

    def change():
        with SessionLocal() as db:
            if what == "cancelled":
                db.get(MedicalTrip, ref).status = "cancelled"
            elif what == "gone":
                db.delete(db.get(MedicalTrip, ref))
            else:
                db.query(User).filter(User.email == "patient@example.com").one().email = "1@deleted.invalid"
            db.commit()

    meanwhile(monkeypatch, change)
    response = upload(client, ref)
    assert (response.status_code, response.json()["detail"]) == (status, detail)
    assert stored() == [] and count(MedicalFile) == 0


def test_the_last_check_and_the_save_hold_the_account_lock(client, monkeypatch):
    ref = make_trip(client)
    held = []

    class Lock:
        def __enter__(self):
            held.append(True)

        def __exit__(self, *_):
            held.pop()

    real = medical_files.log_access
    seen = []
    monkeypatch.setattr(medical_files, "accept_lock", Lock())
    monkeypatch.setattr(medical_files, "log_access", lambda *a: (seen.append(bool(held)), real(*a)))
    assert upload(client, ref).status_code == 201
    assert seen == [True]


# type checks and pictures


@pytest.mark.parametrize("data", [
    b"MZ junk %PDF-1.4", b"\xff\xd8 junk", b"\x89PNG junk", b"RIFF\x00\x00\x00\x00WAVEfmt ",
])
def test_a_near_miss_is_not_the_type(client, data):
    ref = make_trip(client)
    assert upload(client, ref, data, name="x.pdf").json()["detail"] == "bad_file_type"


def fetch(client, ref, data, name):
    row = upload(client, ref, data, name=name)
    assert row.status_code == 201, row.text
    return Image.open(BytesIO(client.get(files_url(ref, row.json()["id"])).content))


@pytest.mark.parametrize("name, format, mode, expected", [
    ("a.jpg", "JPEG", "L", "L"), ("a.jpg", "JPEG", "CMYK", "RGB"), ("a.png", "PNG", "I;16", "I;16"),
    ("a.png", "PNG", "LA", "LA"),
])
def test_the_picture_mode(client, name, format, mode, expected):
    ref = make_trip(client)
    assert fetch(client, ref, picture(format, mode=mode), name).mode == expected


def test_transparency_is_kept(client):
    ref = make_trip(client)
    out = BytesIO()
    Image.new("P", (40, 30), 0).save(out, "PNG", transparency=0)
    assert fetch(client, ref, out.getvalue(), "a.png").mode in ("LA", "RGBA")


@pytest.mark.parametrize("name, format", [("a.jpg", "JPEG"), ("a.webp", "WEBP")])
def test_a_picture_is_saved_at_high_quality(client, name, format):
    ref = make_trip(client)
    noise = Image.frombytes("RGB", (64, 64), random.Random(1).randbytes(64 * 64 * 3))
    out = BytesIO()
    noise.save(out, format, quality=95)
    with Image.open(BytesIO(out.getvalue())) as sent:
        before = sent.convert("RGB").tobytes()
    after = fetch(client, ref, out.getvalue(), name).convert("RGB").tobytes()
    assert sum(abs(a - b) for a, b in zip(before, after, strict=True)) / len(before) < 12


def test_a_cut_off_picture_and_a_bomb_are_refused(client):
    ref = make_trip(client)
    whole = picture("JPEG", (400, 300))
    assert upload(client, ref, whole[:len(whole) // 2], name="a.jpg").json()["detail"] == "bad_file"
    bomb = bytearray(picture("PNG", (1, 1)))
    import struct
    import zlib
    bomb[16:24] = struct.pack(">II", 20000, 20000)
    bomb[29:33] = struct.pack(">I", zlib.crc32(bytes(bomb[12:29])))
    assert upload(client, ref, bytes(bomb), name="a.png").json()["detail"] == "bad_file"


def test_names(client):
    ref = make_trip(client)
    assert upload(client, ref, picture(), name="knee.jpeg").json()["name"] == "knee.jpeg"
    name = "تقرير; a=b.pdf"
    row = upload(client, ref, name=name).json()
    header = client.get(files_url(ref, row["id"])).headers["content-disposition"]
    assert ";" not in header.split("''", 1)[1] and unquote(header.split("''", 1)[1]) == name


# storage and deletion


@pytest.mark.parametrize("where", ["log_access", "commit"])
def test_a_save_that_fails_leaves_nothing(client, monkeypatch, where):
    ref = make_trip(client)

    def fail(*_args, **_kwargs):
        raise RuntimeError("disk full")

    if where == "log_access":
        monkeypatch.setattr(medical_files, "log_access", fail)
    else:
        real = medical_files._may_add
        monkeypatch.setattr(medical_files, "_may_add",
                            lambda db, trip: (real(db, trip), monkeypatch.setattr(db, "commit", fail) if held() else None))

        def held():
            return medical_files.accept_lock.locked()

    with pytest.raises(RuntimeError):
        upload(client, ref)
    assert stored() == [] and count(MedicalFile) == 0


def test_a_delete_that_does_not_commit_keeps_the_file(client, monkeypatch):
    ref = make_trip(client)
    file_id = upload(client, ref).json()["id"]

    def fail(*_args):
        raise RuntimeError("database is locked")

    monkeypatch.setattr("sqlalchemy.orm.Session.commit", fail)
    with pytest.raises(RuntimeError):
        client.delete(files_url(ref, file_id))
    assert len(stored()) == 1


def test_a_file_already_gone_from_disk(client, caplog):
    ref = make_trip(client)
    file_id = upload(client, ref).json()["id"]
    (medical_dir() / stored()[0]).unlink()
    assert client.get(files_url(ref, file_id)).json()["detail"] == "file_not_found"
    with caplog.at_level(logging.ERROR, "medical_files"):
        assert client.delete(files_url(ref, file_id)).status_code == 204
    assert "could not delete" not in caplog.text


def test_one_file_that_cannot_be_deleted_does_not_stop_the_rest(client, monkeypatch, caplog):
    (medical_dir() / "a").write_bytes(b"1")
    (medical_dir() / "b").write_bytes(b"2")
    real = Path.unlink

    def unlink(self, *args, **kwargs):
        if self.name == "a":
            raise PermissionError
        real(self, *args, **kwargs)

    with monkeypatch.context() as patch:
        patch.setattr(Path, "unlink", unlink)
        medical_files.remove_stored(["a", "b"])
    assert stored() == ["a"] and "could not delete" in caplog.text


# doctors


def test_deleted_accounts_are_not_doctors_to_assign_list_or_alert(client):
    ref = make_trip(client)
    make_doctor(client, ref, "1@example.com")
    with SessionLocal() as db:
        db.query(User).filter(User.email == "1@example.com").one().email = "1@deleted.invalid"
        db.commit()
    admin(client)
    assert client.get(DOCTORS).json() == []
    response = client.post(DOCTORS, json={"email": "1@deleted.invalid", "clinic_id": clinic_of(ref)})
    assert response.status_code == 404
    sign_in(client, "patient@example.com")
    notify.outbox.clear()
    upload(client, ref)
    assert [m.to for m in notify.outbox] == []


def test_a_patient_who_is_a_doctor_is_not_told_of_their_own_files(client):
    ref = make_trip(client)
    with SessionLocal() as db:
        db.add(MedicalDoctor(user_id=user_id("patient@example.com"), clinic_id=clinic_of(ref)))
        db.commit()
    notify.outbox.clear()
    upload(client, ref)
    assert [m.to for m in notify.outbox] == []


def test_a_deleted_patient_is_not_told_of_an_answer(client):
    ref = make_trip(client)
    make_doctor(client, ref)
    with SessionLocal() as db:
        db.query(User).filter(User.email == "patient@example.com").one().email = "1@deleted.invalid"
        db.commit()
    notify.outbox.clear()
    assert client.post(reviews_url(ref), json=ANSWER).status_code == 201
    assert [m.to for m in notify.outbox] == []


def test_an_alert_that_fails_breaks_nothing(client, monkeypatch):
    ref = make_trip(client)
    make_doctor(client, ref)

    def fail(_user):
        raise RuntimeError("no contact")

    monkeypatch.setattr(trust, "_contact", fail)
    assert client.post(reviews_url(ref), json=ANSWER).status_code == 201
    sign_in(client, "patient@example.com")
    assert upload(client, ref).status_code == 201


def test_removing_one_assignment_keeps_the_others(client):
    ref = make_trip(client)
    make_doctor(client, ref)
    make_doctor_id = user_id("doctor@example.com")
    with SessionLocal() as db:
        db.add(MedicalDoctor(user_id=make_doctor_id, clinic_id="clinic-demo-5"))
        db.commit()
        first = db.query(MedicalDoctor).order_by(MedicalDoctor.id).first().id
    admin(client)
    assert client.delete(f"{DOCTORS}/{first}").status_code == 204
    assert count(MedicalDoctor) == 1


def test_an_assignment_is_unique(client):
    with SessionLocal() as db:
        db.add_all([MedicalDoctor(user_id=1, clinic_id="c"), MedicalDoctor(user_id=1, clinic_id="c")])
        with pytest.raises(IntegrityError):
            db.commit()


def test_two_admins_assigning_at_once(client):
    ref = make_trip(client)
    account(client, "doctor@example.com", role="guest")
    doctor, clinic = user_id("doctor@example.com"), clinic_of(ref)
    body = medical_review.DoctorIn(email="doctor@example.com", clinic_id=clinic)
    with SessionLocal() as db:
        real = db.commit

        def commit():
            with SessionLocal() as other:  # the other admin gets there first
                other.add(MedicalDoctor(user_id=doctor, clinic_id=clinic))
                other.commit()
            real()

        db.commit = commit
        assert medical_review.add_doctor(body, db)["clinic_id"] == clinic
    assert count(MedicalDoctor) == 1


@pytest.mark.parametrize("meanwhile, status", [(None, 201), ("account", 401)])
def test_an_answer_is_saved_under_the_lock_and_not_for_a_deleted_doctor(client, monkeypatch, meanwhile, status):
    ref = make_trip(client)
    make_doctor(client, ref)
    held, seen = [], []

    class Lock:
        def __enter__(self):
            held.append(True)

        def __exit__(self, *_):
            held.pop()

    real_log, real_require = medical_review.log_access, medical_review.require

    def require(*args, **kwargs):  # after the first checks, before the lock
        if meanwhile:
            with SessionLocal() as db:
                db.query(User).filter(User.email == "doctor@example.com").one().email = "1@deleted.invalid"
                db.commit()
        real_require(*args, **kwargs)

    monkeypatch.setattr(medical_review, "require", require)
    monkeypatch.setattr(medical_review, "accept_lock", Lock())
    monkeypatch.setattr(medical_review, "log_access", lambda *a: (seen.append(bool(held)), real_log(*a)))
    assert client.post(reviews_url(ref), json=ANSWER).status_code == status
    assert seen == ([] if meanwhile else [True])


def test_pictures_are_decoded_one_at_a_time(client, monkeypatch):
    ref = make_trip(client)
    seen = []
    real = medical_files._plain_mode
    monkeypatch.setattr(medical_files, "_plain_mode",
                        lambda *a: (seen.append(medical_files._decoding.locked()), real(*a))[1])
    assert upload(client, ref, picture(), name="a.jpg").status_code == 201
    assert seen == [True]
