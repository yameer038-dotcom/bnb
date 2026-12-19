from datetime import timedelta

from app.clock import syria_today
from app.db import SessionLocal
from app.models import AuthSession, BookingRecord, User


def signup(client, email="Rana@Example.com", password="correct horse", role="guest", name="Rana"):
    return client.post("/api/auth/signup", json={"email": email, "password": password, "name": name, "role": role, "accept_terms": True})


def test_signup_signs_in_and_me_returns_the_user(client):
    response = signup(client)
    assert response.status_code == 201
    assert response.json() == {"id": response.json()["id"], "email": "rana@example.com", "name": "Rana", "role": "guest"}
    assert client.get("/api/auth/me").json()["email"] == "rana@example.com"


def test_cookie_is_http_only_and_lax(client):
    cookie = signup(client).headers["set-cookie"].lower()
    assert "httponly" in cookie and "samesite=lax" in cookie and "secure" not in cookie


def test_password_is_hashed_and_token_is_stored_hashed(client):
    signup(client)
    token = client.cookies.get("session")
    with SessionLocal() as db:
        user = db.query(User).one()
        assert "correct horse" not in user.password_hash
        stored = db.query(AuthSession).one()
        assert stored.token_hash != token and len(stored.token_hash) == 64


def test_signup_rules(client):
    assert signup(client, password="short").status_code == 422
    assert signup(client, email="not-an-email").status_code == 422
    assert signup(client, role="admin").status_code == 422
    assert signup(client).status_code == 201
    taken = signup(client, email="rana@example.com ")
    assert (taken.status_code, taken.json()["detail"]) == (409, "email_taken")


def test_login_logout(client):
    signup(client)
    client.post("/api/auth/logout")
    assert client.get("/api/auth/me").status_code == 401

    wrong_password = client.post("/api/auth/login", json={"email": "rana@example.com", "password": "wrong password"})
    unknown_email = client.post("/api/auth/login", json={"email": "nobody@example.com", "password": "correct horse"})
    assert wrong_password.status_code == unknown_email.status_code == 401
    assert wrong_password.json()["detail"] == unknown_email.json()["detail"] == "bad_login"

    ok = client.post("/api/auth/login", json={"email": " RANA@example.com", "password": "correct horse"})
    assert ok.status_code == 200
    assert client.get("/api/auth/me").json()["name"] == "Rana"


def test_logout_ends_the_session_on_the_server(client):
    signup(client)
    token = client.cookies.get("session")
    client.post("/api/auth/logout")
    client.cookies.set("session", token)
    assert client.get("/api/auth/me").status_code == 401


def test_expired_session_is_rejected(client):
    signup(client)
    with SessionLocal() as db:
        db.query(AuthSession).one().expires_at = AuthSession.now() - timedelta(seconds=1)
        db.commit()
    assert client.get("/api/auth/me").status_code == 401


def test_booking_remembers_the_signed_in_guest(client):
    start = syria_today() + timedelta(days=7)
    body = {"place_id": "courtyard-house", "check_in": str(start), "check_out": str(start + timedelta(days=2)),
            "guests": 2, "pay_method": "card"}
    anonymous = client.post("/api/bookings", json=body)
    assert (anonymous.status_code, anonymous.json()["detail"]) == (401, "sign_in")  # an answer has to reach someone
    user_id = signup(client).json()["id"]
    signed_in = client.post("/api/bookings", json=body).json()["reference"]
    with SessionLocal() as db:
        assert db.get(BookingRecord, signed_in).guest_id == user_id
