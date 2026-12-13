from app.db import SessionLocal
from app.features.handover import whatsapp_digits
from app.models import User
from tests.helpers import account, book, live_place, sign_in


def set_phone(email, phone, verified):
    with SessionLocal() as db:
        user = db.query(User).filter(User.email == email).one()
        user.phone, user.phone_verified = phone, verified
        db.commit()


def setup(client):
    account(client, "host@example.com")
    place_id = live_place(client)
    account(client, "guest@example.com", role="guest")
    reference = book(client, place_id).json()["reference"]
    set_phone("host@example.com", "+963 944 111 222", True)
    set_phone("guest@example.com", "+963 933 333 444", True)
    return place_id, reference


def accept(client, reference):
    sign_in(client, "host@example.com")
    assert client.post(f"/api/host/requests/{reference}/accept").status_code == 200


def test_no_phones_before_acceptance(client):
    _, reference = setup(client)
    assert client.get("/api/handover").json() == []
    sign_in(client, "host@example.com")
    assert client.get("/api/handover").json() == []
    assert client.post(f"/api/host/requests/{reference}/decline").status_code == 200
    assert client.get("/api/handover").json() == []
    sign_in(client, "guest@example.com")
    assert client.get("/api/handover").json() == []


def test_phones_after_acceptance(client):
    _, reference = setup(client)
    accept(client, reference)
    [contact] = client.get("/api/handover").json()
    assert contact == {"reference": reference, "role": "host", "name": "guest",
                       "phone": "+963 933 333 444", "whatsapp": "963933333444"}

    sign_in(client, "guest@example.com")
    [contact] = client.get("/api/handover").json()
    assert contact == {"reference": reference, "role": "guest", "name": "host",
                       "phone": "+963 944 111 222", "whatsapp": "963944111222"}


def test_only_verified_phones(client):
    _, reference = setup(client)
    set_phone("host@example.com", "+963 944 111 222", False)
    set_phone("guest@example.com", "+963 933 333 444", None)
    accept(client, reference)
    assert client.get("/api/handover").json()[0]["phone"] is None
    sign_in(client, "guest@example.com")
    [contact] = client.get("/api/handover").json()
    assert (contact["phone"], contact["whatsapp"]) == (None, None)

    set_phone("host@example.com", None, True)  # verified but no number
    assert client.get("/api/handover").json()[0]["phone"] is None


def test_others_see_nothing(client):
    _, reference = setup(client)
    accept(client, reference)
    account(client, "other@example.com")
    assert client.get("/api/handover").json() == []
    client.cookies.clear()
    assert client.get("/api/handover").status_code == 401


def test_whatsapp_digits():
    assert whatsapp_digits("+963 944-111-222") == "963944111222"
    assert whatsapp_digits("00963944111222") == "963944111222"
    assert whatsapp_digits("0944 111 222") == "963944111222"
    assert whatsapp_digits(None) is None
