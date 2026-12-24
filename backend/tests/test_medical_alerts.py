"""Medical trip alerts: who is told what, and nothing about health in any message."""

from datetime import timedelta

import pytest

from app.clock import syria_today
from app.features import medical_alerts, notify, trust
from tests.helpers import account, admin, sign_in

ADMIN, PATIENT = "admin@example.com", "rana@example.com"
PROCEDURE = "dental_implants"


@pytest.fixture
def people(client):
    """An admin and a signed-in patient, with an empty outbox."""
    admin(client)
    account(client, PATIENT, role="guest")
    notify.outbox.clear()
    return client


def request(client):
    clinic = client.get("/api/medical/clinics", params={"procedure": PROCEDURE, "city": "damascus"}).json()[0]
    body = {"clinic_id": clinic["id"], "procedure": PROCEDURE, "start": str(syria_today() + timedelta(days=20)),
            "guests": 1, "airport": "damascus", "phone": "+963944123456"}
    response = client.post("/api/medical/trips", json=body)
    assert response.status_code == 201
    return response.json()


def sent():
    return [(m.channel, m.to) for m in notify.outbox]


def no_health_details(client, text):
    words = ["dental", "implant", "clinic", "medical", "طب", "عيادة", "أسنان"]
    for row in client.get("/api/medical/clinics").json():
        words += [*row["name"].values()]
    for row in client.get("/api/medical/procedures").json():
        words += [*row["name"].values()]
    assert not [w for w in words if w.lower() in text.lower()]


def decide(client, reference, status):
    sign_in(client, ADMIN)
    notify.outbox.clear()
    return client.post(f"/api/admin/medical/trips/{reference}", json={"status": status})


def test_the_admins_hear_of_a_new_request_once(people):
    trip = request(people)
    assert sent() == [("email", ADMIN)]
    assert trip["reference"] in notify.outbox[0].text
    no_health_details(people, notify.outbox[0].text)
    request(people)  # the same request again keeps the first
    assert len(notify.outbox) == 1


@pytest.mark.parametrize("status", ["confirmed", "declined"])
def test_the_patient_hears_the_answer(people, status):
    reference = request(people)["reference"]
    assert decide(people, reference, status).status_code == 200
    assert sent() == [("email", PATIENT)]
    assert reference in notify.outbox[0].text and status in notify.outbox[0].text
    no_health_details(people, notify.outbox[0].text)
    notify.outbox.clear()
    assert people.post(f"/api/admin/medical/trips/{reference}", json={"status": status}).status_code == 409
    assert notify.outbox == []


def test_the_admins_hear_of_a_cancellation(people):
    reference = request(people)["reference"]
    notify.outbox.clear()
    assert people.post(f"/api/medical/trips/{reference}/cancel").status_code == 200
    assert sent() == [("email", ADMIN)]
    assert reference in notify.outbox[0].text and "cancelled" in notify.outbox[0].text
    no_health_details(people, notify.outbox[0].text)
    notify.outbox.clear()
    assert people.post(f"/api/medical/trips/{reference}/cancel").status_code == 409
    assert notify.outbox == []


@pytest.mark.parametrize("status", ["confirmed", "declined", "cancelled"])
def test_with_a_real_provider_the_alerts_go_through_the_queue(people, monkeypatch, status):
    delivered = []
    monkeypatch.setenv("NOTIFY_BACKEND", "live")
    monkeypatch.setitem(notify._LIVE, "email", lambda to, text: delivered.append((to, text)))

    def wait():
        for sender in list(trust._senders):
            sender.join(timeout=15)

    reference = request(people)["reference"]
    wait()
    assert [to for to, _ in delivered] == [ADMIN]
    delivered.clear()
    if status == "cancelled":  # the patient's own change; the admins hear of it
        response, told = people.post(f"/api/medical/trips/{reference}/cancel"), ADMIN
    else:
        response, told = decide(people, reference, status), PATIENT
    assert response.status_code == 200
    wait()
    assert [to for to, _ in delivered] == [told]
    assert reference in delivered[0][1] and status in delivered[0][1]
    no_health_details(people, delivered[0][1])


def test_a_failing_alert_does_not_fail_the_request(people, monkeypatch):
    tried = []

    def broken(session, reference, user_id, status):
        tried.append(status)
        raise RuntimeError("could not work out who to tell")

    # not notify.send: that fails later, in trust.py, past the error handling tested here
    monkeypatch.setattr(medical_alerts, "_alerts", broken)
    reference = request(people)["reference"]  # the new-trip listener
    response = people.post(f"/api/medical/trips/{reference}/cancel")  # the status-change listener
    assert response.status_code == 200
    assert tried == ["requested", "cancelled"]
    assert notify.outbox == []
    assert people.post(f"/api/medical/trips/{reference}/cancel").status_code == 409  # the change was saved


def test_logs_say_when_no_admin_hears_and_hide_what_was_typed(client, caplog):
    from sqlalchemy import text
    from sqlalchemy.exc import SQLAlchemyError

    from app.db import engine
    from tests.helpers import account

    account(client, "patient@example.com", role="guest")
    with caplog.at_level("ERROR", logger="medical_alerts"):
        request(client)
    logged = " ".join(r.getMessage() for r in caplog.records if r.name == "medical_alerts")
    assert "no admin" in logged and "patient@example.com" not in logged and "+963" not in logged

    try:
        with engine.connect() as connection:
            connection.execute(text("SELECT * FROM no_such_table WHERE phone = :phone"), {"phone": "+963944000111"})
    except SQLAlchemyError as error:
        assert "+963944000111" not in str(error)
    else:
        raise AssertionError("the query should have failed")
