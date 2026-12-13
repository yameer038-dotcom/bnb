"""Create test accounts and a hosted listing, for trying bookings by hand.

    python -m app.demo_accounts

Makes (or resets) three accounts, all with the password "demo12345":
- host@demo.test: a host with a confirmed phone and one live listing
- guest@demo.test: a guest with a confirmed phone
- admin@demo.test: an admin, who confirms wallet payments
For trying the app on your own computer only.
"""

from .auth import hash_password
from .db import SessionLocal, init_db
from .models import Place, User

PASSWORD = "demo12345"
ACCOUNTS = [
    ("host@demo.test", "Hiba (host)", "host", "+963911111111"),
    ("guest@demo.test", "Ghassan (guest)", "guest", "+963922222222"),
    ("admin@demo.test", "Admin", "admin", None),
]
LISTING_ID = "p-demo-host"


def main() -> None:
    init_db()
    with SessionLocal() as db:
        users = {}
        for email, name, role, phone in ACCOUNTS:
            user = db.query(User).filter(User.email == email).first() or User(email=email)
            user.name, user.role, user.password_hash = name, role, hash_password(PASSWORD)
            user.phone, user.phone_verified = phone, phone is not None
            db.add(user)
            users[role] = user
        db.flush()

        place = db.get(Place, LISTING_ID) or Place(id=LISTING_ID, position=10_000)
        place.owner_id = users["host"].id
        place.type, place.city, place.status = "farm", "hama", "live"
        place.price, place.max_guests, place.bedrooms = 50, 8, 3
        place.name = {"en": "Test farm (your host account)", "ar": "مزرعة تجريبية (حساب المضيف)", "fr": "Ferme de test (compte hôte)", "de": "Testhof (Gastgeberkonto)"}
        place.where = {"en": "Orontes riverside, Hama", "ar": "ضفاف العاصي، حماة", "fr": "Bords de l'Oronte, Hama", "de": "Am Orontes, Hama"}
        place.about = {"en": "A listing owned by host@demo.test, for testing bookings.", "ar": "مكان يملكه host@demo.test لتجربة الحجوزات."}
        place.amenities, place.photos = ["solar", "wifi", "pool"], place.photos or []
        for field, value in {"day_use_price": 30, "day_start": "10:00", "day_end": "20:00", "power_hours": 8, "generator": True, "water_tank": True, "heating": "wood", "families_only": False}.items():
            if hasattr(place, field):
                setattr(place, field, value)
        db.add(place)
        db.commit()
    print("Ready. Password for all three: demo12345")
    for email, _, role, _ in ACCOUNTS:
        print(f"  {role:5}  {email}")
    print(f"  listing: #/place/{LISTING_ID}")


if __name__ == "__main__":
    main()
