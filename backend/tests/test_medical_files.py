"""Medical reports: who may see a file, what may be uploaded, the access log, and export and deletion."""

import asyncio
import os
import random
import struct
import time
from datetime import timedelta
from io import BytesIO
from pathlib import Path
from urllib.parse import quote

import pytest
from PIL import Image, ImageOps
from PIL.PngImagePlugin import PngInfo

from app.clock import syria_today
from app.db import SessionLocal, engine
from app.features import medical_files
from app.features.medical_files import MAX_BYTES, MedicalAccessLog, MedicalFile, medical_dir
from app.features.medical_review import MedicalDoctor, MedicalReview
from app.features.medical_trips import MedicalTrip
from app.features.verification import private_dir
from app.models import User
from app.photos import clean_copies
from app.storage import uploads_dir
from tests.helpers import account, admin, sign_in

PDF = b"%PDF-1.4\nmy blood test\n%%EOF"


def picture(format="JPEG", size=(40, 30), mode="RGB", **options) -> bytes:
    out = BytesIO()
    Image.new(mode, size, 120).save(out, format, **options)
    return out.getvalue()


def make_trip(client, email="patient@example.com") -> str:
    """Sign up a patient and send a trip request; stays signed in as them."""
    account(client, email, role="guest")
    clinic = client.get("/api/medical/clinics", params={"procedure": "dental_implants", "city": "damascus"}).json()[0]
    body = {"clinic_id": clinic["id"], "procedure": "dental_implants", "start": str(syria_today() + timedelta(days=20)),
            "guests": 1, "airport": "", "phone": "+963944123456"}
    response = client.post("/api/medical/trips", json=body)
    assert response.status_code == 201, response.text
    return response.json()["reference"]


def make_doctor(client, reference, email="doctor@example.com", other_clinic=False):
    account(client, email, role="guest")
    with SessionLocal() as db:
        user = db.query(User).filter(User.email == email).one()
        clinic_id = db.get(MedicalTrip, reference).clinic_id
        db.add(MedicalDoctor(user_id=user.id, clinic_id="clinic-demo-5" if other_clinic else clinic_id))
        db.commit()


def upload(client, reference, data=PDF, name="report.pdf", kind="report", consent="true"):
    params = {"kind": kind}
    if consent is not None:
        params["consent"] = consent
    headers = {} if name is None else {"X-File-Name": quote(name, safe="")}
    return client.post(f"/api/medical/trips/{reference}/files", params=params, content=data, headers=headers)


def files_url(reference, file_id=""):
    return f"/api/medical/trips/{reference}/files" + (f"/{file_id}" if file_id else "")


def stored():
    return sorted(p.name for p in medical_dir().iterdir())


def actions():
    with SessionLocal() as db:
        return [(row.action, row.file_id) for row in db.query(MedicalAccessLog).order_by(MedicalAccessLog.id)]


def set_status(reference, status):
    with SessionLocal() as db:
        db.get(MedicalTrip, reference).status = status
        db.commit()


@pytest.fixture(autouse=True)
def _empty_folder():
    """The private folder is shared by the whole test run."""
    for path in medical_dir().iterdir():
        path.unlink()


def test_the_patient_adds_lists_reads_and_deletes_a_file(client):
    ref = make_trip(client)
    response = upload(client, ref)
    assert response.status_code == 201, response.text
    row = response.json()
    assert set(row) == {"id", "kind", "name", "media_type", "size", "created_at"}
    assert (row["kind"], row["name"], row["media_type"], row["size"]) == ("report", "report.pdf", "application/pdf", len(PDF))
    assert client.get(files_url(ref)).json() == [row]
    with SessionLocal() as db:
        saved = db.get(MedicalFile, row["id"])
        assert saved.consent_at is not None and saved.trip_reference == ref
        assert saved.stored_name != "report.pdf" and stored() == [saved.stored_name]
        assert not (uploads_dir() / saved.stored_name).exists()
    got = client.get(files_url(ref, row["id"]))
    assert got.status_code == 200 and got.content == PDF
    assert got.headers["cache-control"] == "no-store" and got.headers["x-content-type-options"] == "nosniff"
    assert got.headers["content-disposition"].startswith("attachment")
    assert got.headers["content-type"] == "application/pdf"
    assert client.delete(files_url(ref, row["id"])).status_code == 204
    assert stored() == [] and client.get(files_url(ref)).json() == []
    assert client.get(files_url(ref, row["id"])).json()["detail"] == "file_not_found"
    assert [a for a, _ in actions()] == ["upload", "view", "view", "delete", "view"]
    assert actions()[0] == ("upload", row["id"]) and actions()[3] == ("delete", row["id"])


def test_only_the_patient_the_clinics_doctor_and_admins_see_a_file(client):
    ref = make_trip(client)
    file_id = upload(client, ref).json()["id"]
    make_doctor(client, ref, "elsewhere@example.com", other_clinic=True)
    account(client, "stranger@example.com", role="guest")
    before = actions()
    for email in ("stranger@example.com", "elsewhere@example.com"):
        sign_in(client, email)
        for response in (client.get(files_url(ref)), client.get(files_url(ref, file_id)), client.delete(files_url(ref, file_id)),
                         upload(client, ref)):
            assert response.status_code == 404 and response.json()["detail"] == "request_not_found"
    assert client.get(files_url("MED-000000000000")).json()["detail"] == "request_not_found"
    assert actions() == before
    client.cookies.clear()
    assert client.get(files_url(ref, file_id)).status_code == 401

    make_doctor(client, ref)
    assert [f["id"] for f in client.get(files_url(ref)).json()] == [file_id]
    assert client.get(files_url(ref, file_id)).content == PDF
    assert client.delete(files_url(ref, file_id)).status_code == 404  # a doctor reads, no more
    assert upload(client, ref).status_code == 404

    admin(client)
    assert client.get(files_url(ref, file_id)).content == PDF
    assert upload(client, ref).status_code == 404
    assert client.delete(files_url(ref, file_id)).status_code == 204
    assert stored() == []


def test_a_file_is_found_only_under_its_own_trip(client):
    first = make_trip(client)
    file_id = upload(client, first).json()["id"]
    other = make_trip(client, "second@example.com")
    assert client.get(files_url(other, file_id)).json()["detail"] == "file_not_found"
    assert client.delete(files_url(other, file_id)).json()["detail"] == "file_not_found"
    assert len(stored()) == 1


def test_consent_type_size_and_count_are_checked(client):
    ref = make_trip(client)
    for consent in (None, "false"):
        response = upload(client, ref, consent=consent)
        assert response.status_code == 403 and response.json()["detail"] == "consent_needed"
    for data in (b"", b"MZ\x90\x00 a program", b"<html><script>alert(1)</script>", b"GIF89a....", b"DICM"):
        response = upload(client, ref, data, name="x.pdf")
        assert response.status_code == 415 and response.json()["detail"] == "bad_file_type", data
    broken = upload(client, ref, b"\xff\xd8\xff nothing more", name="x.jpg")
    assert broken.json()["detail"] == "bad_file"
    big = upload(client, ref, b"%PDF-" + b"0" * MAX_BYTES)
    assert big.status_code == 413 and big.json()["detail"] == "file_too_large"
    huge = upload(client, ref, picture("PNG", (8000, 7000), "1"), name="x.png")
    assert huge.status_code == 413 and huge.json()["detail"] == "file_too_large"
    assert upload(client, ref, kind="scan").status_code == 422
    assert stored() == []
    assert upload(client, ref, b"%PDF-" + b"0" * (MAX_BYTES - 5)).status_code == 201
    for _ in range(9):
        assert upload(client, ref).status_code == 201
    eleventh = upload(client, ref)
    assert eleventh.status_code == 400 and eleventh.json()["detail"] == "too_many_files"
    assert len(stored()) == 10


def test_files_can_be_added_only_while_the_trip_is_open_and_deleted_any_time(client):
    ref = make_trip(client)
    set_status(ref, "confirmed")
    file_id = upload(client, ref).json()["id"]
    for status in ("declined", "cancelled"):
        set_status(ref, status)
        response = upload(client, ref)
        assert response.status_code == 409 and response.json()["detail"] == "trip_closed"
    assert client.get(files_url(ref, file_id)).status_code == 200
    assert client.delete(files_url(ref, file_id)).status_code == 204


def set_end(reference, days_from_today):
    with SessionLocal() as db:
        db.get(MedicalTrip, reference).end_date = syria_today() + timedelta(days=days_from_today)
        db.commit()


def test_a_doctor_reads_only_while_the_trip_is_open(client):
    ref = make_trip(client)
    file_id = upload(client, ref).json()["id"]
    make_doctor(client, ref)
    urls = (files_url(ref), files_url(ref, file_id), f"/api/medical/trips/{ref}/reviews")
    set_end(ref, 0)  # the last day still counts
    for status in ("requested", "confirmed"):
        set_status(ref, status)
        assert [client.get(url).status_code for url in urls] == [200, 200, 200]
    for status, end in (("declined", 20), ("cancelled", 20), ("confirmed", -1)):
        set_status(ref, status)
        set_end(ref, end)
        for url in urls:
            response = client.get(url)
            assert response.status_code == 404 and response.json()["detail"] == "request_not_found", (status, url)
    sign_in(client, "patient@example.com")
    assert [client.get(url).status_code for url in urls] == [200, 200, 200]  # their own, for as long as they like


def test_nothing_is_added_to_a_trip_that_has_ended(client):
    ref = make_trip(client)
    set_status(ref, "confirmed")
    set_end(ref, 0)
    file_id = upload(client, ref).json()["id"]
    set_end(ref, -1)
    response = upload(client, ref)
    assert response.status_code == 409 and response.json()["detail"] == "trip_closed"
    assert len(stored()) == 1 and client.delete(files_url(ref, file_id)).status_code == 204


def test_no_medical_answer_may_be_cached(client):
    ref = make_trip(client)
    paths = ["/api/medical/procedures", "/api/medical/trips", files_url(ref), f"/api/medical/trips/{ref}/reviews",
             "/api/medical/doctor/me", "/api/admin/medical/doctors", files_url("MED-000000000000")]
    for path in paths:  # refusals too
        assert client.get(path).headers["cache-control"] == "no-store", path


def test_pictures_lose_their_hidden_data_and_stay_readable(client):
    ref = make_trip(client)
    exif = Image.Exif()
    exif[0x8825] = {1: "N", 2: (33.0, 30.0, 0.0)}  # where it was taken
    exif[0x0110] = "Secret phone"
    exif[0x0112] = 6  # turned on its side
    text = PngInfo()
    text.add_text("Comment", "Secret phone")
    cases = [("photo.jpg", "image/jpeg", "JPEG", picture(exif=exif, comment=b"Secret phone")),
             ("scan.png", "image/png", "PNG", picture("PNG", pnginfo=text, exif=exif)),
             ("shot.webp", "image/webp", "WEBP", picture("WEBP", exif=exif)),
             ("xray.png", "image/png", "PNG", picture("PNG", mode="L", pnginfo=text))]
    for name, media_type, format, data in cases:
        row = upload(client, ref, data, name=name, kind="xray")
        assert row.status_code == 201, row.text
        got = client.get(files_url(ref, row.json()["id"]))
        assert got.headers["content-type"] == media_type and got.headers["content-disposition"].startswith("inline")
        assert b"Secret phone" not in got.content and len(got.content) == row.json()["size"]
        with Image.open(BytesIO(got.content)) as image:
            assert image.format == format and not image.getexif() and "comment" not in image.info
            if name == "xray.png":
                assert image.mode == "L" and image.size == (40, 30)
            else:
                assert image.size == (30, 40)  # turned upright


def send_body(monkeypatch, body):
    """Stand in for a client that sends slowly: `body` is what the server reads."""
    monkeypatch.setattr("starlette.requests.Request.stream", body)


def test_no_database_connection_is_held_while_the_file_arrives(client, monkeypatch):
    ref = make_trip(client)
    held = []

    async def body(request):
        held.append(engine.pool.checkedout())
        yield PDF

    send_body(monkeypatch, body)
    assert upload(client, ref).status_code == 201
    assert held == [0]


def test_the_trip_is_checked_again_after_the_file_arrived(client, monkeypatch):
    ref = make_trip(client)

    async def body(request):
        set_status(ref, "cancelled")
        yield PDF

    send_body(monkeypatch, body)
    assert upload(client, ref).json()["detail"] == "trip_closed"
    assert stored() == []


def test_a_stalled_upload_is_dropped(client, monkeypatch):
    ref = make_trip(client)

    async def body(request):
        yield b"%PDF-"
        await asyncio.sleep(5)

    send_body(monkeypatch, body)
    monkeypatch.setattr(medical_files, "BODY_SECONDS", 0.05)
    response = upload(client, ref)
    assert response.status_code == 408 and response.json()["detail"] == "bad_file"
    assert stored() == []


@pytest.mark.parametrize("error", [TypeError, KeyError, struct.error])
def test_damaged_camera_notes_leave_the_picture_as_it_lies(client, monkeypatch, error):
    def broken(*args, **kwargs):
        raise error("bad EXIF")

    monkeypatch.setattr(ImageOps, "exif_transpose", broken)
    ref = make_trip(client)
    response = upload(client, ref, picture(), name="x.jpg")
    assert response.status_code == 201, response.text
    with Image.open(BytesIO(clean_copies(picture())[0])) as copy:  # the listing photos too
        assert copy.size == (40, 30)


def stored_picture(client, ref, data, name):
    row = upload(client, ref, data, name=name)
    assert row.status_code == 201, row.text
    return Image.open(BytesIO(client.get(files_url(ref, row.json()["id"])).content))


def test_lossless_webp_stays_lossless_and_grey_stays_grey(client):
    ref = make_trip(client)
    noise = Image.effect_noise((64, 64), 60).convert("RGB")
    out = BytesIO()
    noise.save(out, "WEBP", lossless=True)
    assert stored_picture(client, ref, out.getvalue(), "a.webp").tobytes() == noise.tobytes()
    out = BytesIO()
    noise.save(out, "WEBP", quality=50)
    row = upload(client, ref, out.getvalue(), name="b.webp").json()
    assert b"VP8L" not in client.get(files_url(ref, row["id"])).content  # a lossy one is not blown up

    for mode, kept, options in (("1", "L", {}), ("L", "L", {}), ("LA", "LA", {}), ("P", "L", {}), ("L", "LA", {"transparency": 120}),
                                ("RGB", "RGBA", {"transparency": (120, 0, 0)}), ("I;16", "I;16", {})):
        image = Image.new(mode, (8, 8), 1 if mode in ("1", "P") else None)
        if mode == "P":
            image.putpalette([0, 0, 0, 90, 90, 90])
        out = BytesIO()
        image.save(out, "PNG", **options)
        got = stored_picture(client, ref, out.getvalue(), "c.png")
        assert got.mode.startswith("I") if kept == "I;16" else got.mode == kept, (mode, options, got.mode)


def test_a_50_megapixel_phone_picture_is_accepted(client):
    ref = make_trip(client)
    assert upload(client, ref, picture("JPEG", (8160, 6120), "L"), name="big.jpg").status_code == 201


def aged(name, data=PDF):
    """A file on disk that has been there for more than an hour."""
    path = medical_dir() / name
    path.write_bytes(data)
    os.utime(path, (time.time() - 3700,) * 2)
    return path


def set_aside():
    folder = private_dir() / "medical-orphans"
    return sorted(p.name for p in folder.iterdir()) if folder.exists() else []


def test_files_without_a_row_are_set_aside_after_an_hour_and_never_deleted(client):
    ref = make_trip(client)
    upload(client, ref)
    kept = stored()[0]
    os.utime(medical_dir() / kept, (time.time() - 3700,) * 2)
    aged("old-orphan.pdf")
    (medical_dir() / "new-orphan.pdf").write_bytes(PDF)
    with SessionLocal() as db:
        assert medical_files.sweep_orphans(db) == 1
    assert stored() == sorted([kept, "new-orphan.pdf"])
    assert set_aside() == ["old-orphan.pdf"]
    assert (private_dir() / "medical-orphans" / "old-orphan.pdf").read_bytes() == PDF


def test_a_database_that_knows_no_file_moves_nothing(client):
    before = set_aside()
    aged("someone-elses.pdf")
    with SessionLocal() as db:
        assert medical_files.sweep_orphans(db) == 0
    assert stored() == ["someone-elses.pdf"] and set_aside() == before


def test_the_demo_builder_keeps_away_from_the_real_private_files():
    tool = Path(__file__).resolve().parents[2] / "tools" / "build_demo_data.py"
    source = tool.read_text(encoding="utf-8")
    assert 'os.environ["PRIVATE_DIR"] = str(Path(folder' in source
    assert source.index('os.environ["PRIVATE_DIR"]') < source.index("from app.")


def test_a_stored_picture_is_not_larger_than_allowed(client):
    ref = make_trip(client)
    noise = Image.frombytes("L", (4000, 4000), random.Random(1).randbytes(16_000_000))
    out = BytesIO()
    noise.save(out, "JPEG", quality=60)
    sent = out.getvalue()
    assert len(sent) <= MAX_BYTES
    out = BytesIO()
    noise.save(out, "JPEG", quality=95)
    assert out.tell() > MAX_BYTES  # saved as before, it would be over
    row = upload(client, ref, sent, name="scan.jpg")
    assert row.status_code == 201, row.text
    assert row.json()["size"] <= MAX_BYTES


def test_a_lossless_picture_that_would_grow_too_large_is_refused(client, monkeypatch):
    ref = make_trip(client)
    data = picture("PNG")
    monkeypatch.setattr(medical_files, "MAX_BYTES", len(data))
    monkeypatch.setattr(Image.Image, "save", lambda self, out, **options: out.write(b"0" * (len(data) + 1)))
    response = upload(client, ref, data, name="x.png")
    assert response.status_code == 413 and response.json()["detail"] == "file_too_large"
    assert stored() == []


def test_the_name_cannot_leave_the_folder_or_disguise_the_file(client):
    ref = make_trip(client)
    cases = {"../../etc/passwd": "passwd.pdf", "C:\\x\\virus.exe": "virus.exe.pdf", "a\r\nb\u202e.pdf": "ab.pdf",
             "": "file.pdf", "تقرير طبي.pdf": "تقرير طبي.pdf", "n" * 300 + ".PDF": "n" * 116 + ".PDF"}
    for sent, kept in cases.items():
        row = upload(client, ref, name=sent).json()
        assert row["name"] == kept
        got = client.get(files_url(ref, row["id"]))
        assert got.status_code == 200 and got.headers["content-disposition"].isascii()
    assert all(len(n) == 36 and n.endswith(".pdf") for n in stored())


def test_the_name_comes_from_a_header_and_never_from_the_address(client):
    ref = make_trip(client)
    assert upload(client, ref, name=None).json()["name"] == "file.pdf"
    response = client.post(files_url(ref), params={"consent": "true", "name": "in the address.pdf"}, content=PDF)
    assert response.status_code == 201 and response.json()["name"] == "file.pdf"


def test_export_lists_names_dates_and_reviews(client):
    ref = make_trip(client)
    upload(client, ref, name="my knee.pdf")
    with SessionLocal() as db:
        db.add(MedicalReview(trip_reference=ref, doctor_id=999, decision="suitable", note="come along", price_estimate=500))
        db.commit()
    data = client.get("/api/account/export").json()
    assert [(f["trip_reference"], f["name"]) for f in data["medical_files"]] == [(ref, "my knee.pdf")]
    assert data["medical_files"][0]["created_at"] and "stored_name" not in data["medical_files"][0]
    assert [(r["decision"], r["note"], r["price_estimate"]) for r in data["medical_reviews"]] == [("suitable", "come along", 500)]
    assert "doctor_id" not in data["medical_reviews"][0] and data["doctor_of_clinics"] == []

    make_doctor(client, ref)
    data = client.get("/api/account/export").json()
    assert data["medical_files"] == [] and data["medical_reviews"] == [] and len(data["doctor_of_clinics"]) == 1


def delete_account(client):
    return client.request("DELETE", "/api/account", json={"password": "long enough"})


def test_a_doctor_who_leaves_takes_the_assignment_but_not_the_patients_answer(client):
    ref = make_trip(client)
    make_doctor(client, ref)
    answer = {"decision": "suitable", "note": "come along", "price_estimate": 500}
    assert client.post(f"/api/medical/trips/{ref}/reviews", json=answer).status_code == 201
    with SessionLocal() as db:
        doctor_id = db.query(User).filter(User.email == "doctor@example.com").one().id
        assert db.query(MedicalReview).one().doctor_id == doctor_id  # the user id, not the assignment
    assert client.get("/api/account/export").json()["medical_reviews"] == []  # about someone else's health
    assert delete_account(client).status_code == 200
    with SessionLocal() as db:
        assert db.query(MedicalDoctor).count() == 0
        assert db.query(MedicalReview).one().doctor_id == doctor_id
    sign_in(client, "patient@example.com")
    assert [r["note"] for r in client.get("/api/account/export").json()["medical_reviews"]] == ["come along"]


def test_deleting_an_account_removes_its_files_and_medical_rows_only(client):
    ref = make_trip(client)
    upload(client, ref)
    other = make_trip(client, "second@example.com")
    upload(client, other)
    with SessionLocal() as db:
        keep = db.query(MedicalFile).filter(MedicalFile.trip_reference == other).one().stored_name
        db.add(MedicalReview(trip_reference=ref, doctor_id=999, decision="suitable", note="", price_estimate=None))
        db.commit()
    make_doctor(client, ref)
    client.get(files_url(ref))
    assert delete_account(client).status_code == 200  # the doctor leaves: the patient's things stay
    with SessionLocal() as db:
        assert db.query(MedicalDoctor).count() == 0 and db.query(MedicalFile).count() == 2
        assert db.query(MedicalReview).count() == 1

    sign_in(client, "patient@example.com")
    set_status(ref, "cancelled")
    assert delete_account(client).status_code == 200
    assert stored() == [keep]
    with SessionLocal() as db:
        assert [f.trip_reference for f in db.query(MedicalFile)] == [other]
        assert db.query(MedicalReview).count() == 0
        assert {row.trip_reference for row in db.query(MedicalAccessLog)} == {other}
