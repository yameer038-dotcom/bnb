"""BE2-06: a host verified for a home only (no car papers were checked) publishes a car; the car shows the verified tick."""
from _env import make_client, ROOT  # noqa
from tests.helpers import account
from app.db import SessionLocal
from app.features.verification import Verification
from app.models import User

CAR = {"make": "Kia", "model": "Rio", "category": "small", "seats": 5, "gearbox": "manual", "fuel": "petrol", "year": 2018,
       "title": {"en": "Kia"}, "city": "damascus", "price": 30}
with make_client() as client:
    account(client, "host@example.com")  # tick with offers == ["home"], what a home-only verification stores
    car = client.post("/api/provider/cars", json=CAR).json()
    r = client.post(f"/api/provider/cars/{car['id']}/publish")
    with SessionLocal() as db:
        row = db.get(Verification, db.query(User).filter(User.email == "host@example.com").one().id)
        print("publish car:", r.status_code, "| verified flag on the car:", r.json().get("verified"),
              "| what was checked (offers):", row.offers, "| files:", row.files)
    assert r.status_code != 200, "car went live although no car registration/insurance/photo was ever checked"
    print("PASS")
