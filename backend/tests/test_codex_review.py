"""Faults found by the Codex reviews of December 2026, each with the test that was missing."""

import os
import subprocess
import sys

import pytest

from app import ratelimit
from tests.helpers import account, sign_in
from tests.test_medical_review import ANSWER, DOCTOR, PATIENT, upload, world  # noqa: F401


def test_an_answer_does_not_cover_a_report_the_doctor_never_saw(world):  # noqa: F811
    client, reference, _ = world
    upload(client, reference)
    sign_in(client, DOCTOR)
    seen = [f["id"] for f in client.get(f"/api/medical/trips/{reference}/files").json()]
    assert len(seen) == 1
    sign_in(client, PATIENT)
    upload(client, reference)  # while the doctor is writing
    sign_in(client, DOCTOR)
    url = f"/api/medical/trips/{reference}/reviews"
    refused = client.post(url, json={**ANSWER, "seen_files": seen})
    assert (refused.status_code, refused.json()["detail"]) == (409, "new_files")
    assert client.post(url, json=ANSWER).status_code == 409, "a page from before the check says nothing of files"
    assert client.get(url).json() == []
    assert client.get("/api/medical/doctor/trips").json()[0]["awaiting"] is True
    seen = [f["id"] for f in client.get(f"/api/medical/trips/{reference}/files").json()]
    assert client.post(url, json={**ANSWER, "seen_files": seen}).status_code == 201
    assert client.get("/api/medical/doctor/trips").json()[0]["awaiting"] is False


def test_the_assistant_prices_a_medical_trip_without_the_persons_own_listings(client):
    from datetime import timedelta

    from app.clock import syria_today
    from app.db import SessionLocal
    from app.features import assistant
    from app.features.services.models import ServiceListing
    from app.models import Place, User

    account(client, "me@example.com")
    clinic = client.get("/api/medical/clinics").json()[0]
    args = {"clinic_id": clinic["id"], "procedure": clinic["procedures"][0]["key"], "start": str(syria_today() + timedelta(days=30)), "airport": "damascus"}
    with SessionLocal() as db:
        me = db.query(User).filter(User.email == "me@example.com").one().id
        for model in (Place, ServiceListing):
            db.query(model).update({"owner_id": me})
        db.commit()

        def draft(user_id):
            state = assistant._new_state(None, user_id)
            assert "error" not in assistant.run_tool(db, "propose_medical_trip", args, "en", state)
            return state["medical"]

        assert draft(None)["stay_name"] and draft(None)["cost"]["arrival"]
        assert draft(me)["stay_name"] is None and draft(me)["cost"]["arrival"] == 0


def test_the_assistant_is_told_who_asks(client, monkeypatch):
    from app.features import assistant

    seen = []
    monkeypatch.setattr(assistant, "available", lambda: True)
    monkeypatch.setattr(assistant.gemini, "provider", lambda: "anthropic")
    monkeypatch.setattr(assistant, "run_turn", lambda *args, **kwargs: seen.append(kwargs) or {"reply": "x"})
    client.post("/api/assistant", json={"message": "hello"})
    user = account(client, "me@example.com")
    client.post("/api/assistant", json={"message": "hello"})
    assert seen == [{}, {"user_id": user["id"]}]


@pytest.mark.parametrize("name", ["production", "Production", "PRODUCTION"])
def test_the_live_site_never_starts_without_secure_cookies(name):
    env = {**os.environ, "APP_ENV": name, "SECURE_COOKIES": "", "NOTIFY_BACKEND": "log", "BNB_SKIP_DOTENV": "1", "DATABASE_URL": "sqlite://"}
    done = subprocess.run([sys.executable, "-c", "import app.main"], env=env, capture_output=True, text=True, timeout=60)
    assert done.returncode != 0 and "SECURE_COOKIES=1" in done.stderr


def test_quiet_addresses_are_forgotten_whichever_way_they_were_counted(monkeypatch):
    clock = [1000.0]
    monkeypatch.setattr(ratelimit.time, "monotonic", lambda: clock[0])
    monkeypatch.setattr(ratelimit, "_SWEEP_ABOVE", 5)
    ratelimit.reset()
    for n in range(6):
        ratelimit.current_ip.set(f"10.0.0.{n}")
        ratelimit.require("x", per_ip=3)
    clock[0] += ratelimit._LONGEST_WINDOW + 1
    ratelimit.current_ip.set("10.0.0.99")
    ratelimit.require("x", per_ip=3)
    assert list(ratelimit._hits) == [("x:ip", "10.0.0.99")]
    # not again at once, however many there are: it holds up every other request
    for n in range(10):
        ratelimit.current_ip.set(f"10.0.1.{n}")
        ratelimit.require("x", per_ip=3)
    ratelimit._hits[("old", 1)].append(0.0)
    ratelimit.require("x", per_ip=3)
    assert ("old", 1) in ratelimit._hits
    clock[0] += ratelimit._SWEEP_EVERY
    ratelimit.require("x", per_ip=3)
    assert ("old", 1) not in ratelimit._hits
    ratelimit.reset()
