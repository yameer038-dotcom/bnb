from datetime import timedelta
from app.clock import syria_today


def account(client, email, role="host", verified=True):
    """Sign up and stay signed in as this user. Hosts get a verified phone, which publishing needs."""
    client.cookies.clear()
    body = {"email": email, "password": "long enough", "name": email.split("@")[0], "role": role, "accept_terms": True}
    response = client.post("/api/auth/signup", json=body)
    assert response.status_code == 201
    if role == "host" and verified:
        verify_phone(email)
        give_tick(email)
    return response.json()


def verify_phone(email):
    """Give the user a verified phone directly in the database (tests/test_trust.py checks the real way)."""
    from app.db import SessionLocal
    from app.models import User

    with SessionLocal() as db:
        user = db.query(User).filter(User.email == email).one()
        user.phone, user.phone_verified = f"+9639{user.id:08d}", True
        db.commit()


def give_tick(email):
    """Give the host the verified tick directly (tests/test_verification.py checks the real way)."""
    from datetime import datetime, timezone

    from app.db import SessionLocal
    from app.features.verification import Verification
    from app.models import User

    with SessionLocal() as db:
        user = db.query(User).filter(User.email == email).one()
        row = db.get(Verification, user.id) or Verification(user_id=user.id, files={}, offers=["home"], checked=[], offline=[], history=[])
        row.status, row.verified_at = "verified", datetime.now(timezone.utc)
        row.offers = ["home", "car", "driver", "guide"]  # checked for everything a test host may publish
        db.add(row)
        db.commit()


def sign_in(client, email):
    client.cookies.clear()
    assert client.post("/api/auth/login", json={"email": email, "password": "long enough"}).status_code == 200


def live_place(client, price=50):
    """Create and publish a place as the signed-in host."""
    body = {"type": "farm", "city": "hama", "name": {"en": "Test farm"}, "price": price, "max_guests": 6}
    place = client.post("/api/host/places", json=body).json()
    assert client.post(f"/api/host/places/{place['id']}/publish").status_code == 200
    return place["id"]


def book(client, place_id, start_in_days=7, nights=2):
    start = syria_today() + timedelta(days=start_in_days)
    body = {"place_id": place_id, "check_in": str(start), "check_out": str(start + timedelta(days=nights)),
            "guests": 2, "pay_method": "card"}
    return client.post("/api/bookings", json=body)


def admin(client, email="admin@example.com"):
    """Sign up, become an admin and stay signed in."""
    from app.db import SessionLocal
    from app.models import User

    account(client, email, role="guest")
    with SessionLocal() as db:
        db.query(User).filter(User.email == email).one().role = "admin"
        db.commit()


def wallet_book(client, place_id, start_in_days=7, nights=2, number="12345"):
    start = syria_today() + timedelta(days=start_in_days)
    body = {"place_id": place_id, "check_in": str(start), "check_out": str(start + timedelta(days=nights)),
            "guests": 2, "pay_method": "shamcash", "transaction_number": number}
    return client.post("/api/bookings", json=body)
