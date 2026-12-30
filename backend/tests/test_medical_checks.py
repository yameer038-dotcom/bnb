"""The verified clinic file: patients see what was checked and, just as openly, what was not."""

from datetime import timedelta

import pytest

from app.clock import syria_today
from app.db import SessionLocal
from app.features.medical_checks import ITEMS, MedicalClinicCheck
from tests.helpers import account, admin

CLINIC = "clinic-demo-1"
URL = f"/api/admin/medical/clinics/{CLINIC}/checks"


def check(**changes):
    today = syria_today()
    return {"detail": "Licence 1234, Ministry of Health", "evidence": "photo of the licence", "checked_on": str(today),
            "expires_on": str(today + timedelta(days=180)), **changes}


def public(client):
    return {e["item"]: e for e in client.get(f"/api/medical/clinics/{CLINIC}/file").json()}


def test_a_clinic_nobody_checked_says_so(client):
    found = public(client)
    assert list(found) == list(ITEMS) and {e["status"] for e in found.values()} == {"not_checked"}
    assert client.get("/api/medical/clinics/nothing/file").status_code == 404


def test_an_admin_records_a_check_and_the_evidence_stays_with_admins(client):
    admin(client)
    assert client.put(f"{URL}/licence", json=check()).status_code == 200
    assert client.get(URL).json()[0]["evidence"] == "photo of the licence"
    client.cookies.clear()
    licence = public(client)["licence"]
    assert licence["status"] == "checked" and licence["detail"].startswith("Licence 1234")
    assert "evidence" not in licence and "checked_by" not in licence


def test_an_old_check_no_longer_counts(client):
    admin(client)
    client.put(f"{URL}/doctor", json=check(detail="Dr named on the licence"))
    with SessionLocal() as db:
        row = db.query(MedicalClinicCheck).one()
        row.expires_on = syria_today() - timedelta(days=1)
        db.commit()
    entry = public(client)["doctor"]
    assert entry["status"] == "expired" and "detail" not in entry


def test_a_second_check_replaces_the_first_and_one_can_be_removed(client):
    admin(client)
    client.put(f"{URL}/visit", json=check(detail="first visit"))
    client.put(f"{URL}/visit", json=check(detail="second visit"))
    assert public(client)["visit"]["detail"] == "second visit"
    assert client.delete(f"{URL}/visit").status_code == 204
    assert public(client)["visit"]["status"] == "not_checked"


@pytest.mark.parametrize("bad", [{"detail": "  a "}, {"detail": "x" * 301}, {"checked_on": str(syria_today() + timedelta(days=1))},
                                 {"expires_on": str(syria_today())}, {"expires_on": str(syria_today() + timedelta(days=500))}])
def test_a_check_that_makes_no_sense_is_refused(client, bad):
    admin(client)
    assert client.put(f"{URL}/licence", json=check(**bad)).status_code == 422


def test_only_admins_record_checks(client):
    assert client.put(f"{URL}/licence", json=check()).status_code == 401
    account(client, "host@example.com")
    assert client.put(f"{URL}/licence", json=check()).status_code == 403
    assert client.get(URL).status_code == 403
    admin(client)
    assert client.put(f"{URL}/no_such_item", json=check()).status_code == 422
