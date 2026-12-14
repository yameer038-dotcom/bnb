"""Create test accounts and a hosted listing, for trying bookings by hand.

    python -m app.demo_accounts

Makes (or resets) three accounts, all with the password "demo12345":
- host@demo.test: a host with a confirmed phone, one live listing and one car for rent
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
CAR_ID = "car-demo-host"


# Finished stays by the test guest, each with a review, so the reviews box has content.
REVIEWS = [
    (5, "Very clean, quiet at night, and the host answered on WhatsApp straight away."),
    (4, "Nice pool and garden. Power cut once, but the generator came on quickly."),
    (5, "بيت مرتب والمضيفة لطيفة، المسبح نظيف. رح نرجع أكيد."),
]


def add_reviews(db, guest, place) -> None:
    from datetime import date, timedelta

    from .features.reviews import Review, update_rating
    from .models import BookingRecord

    for i, (stars, text) in enumerate(REVIEWS):
        reference = f"DEMO-REVIEW-{i + 1}"
        if db.get(BookingRecord, reference) is None:
            end = date.today() - timedelta(days=10 + 20 * i)
            db.add(BookingRecord(reference=reference, place_id=place.id, check_in=end - timedelta(days=2), check_out=end,
                                 guests=2, pay_method="card", transaction_number="", total=100, pay_now=10,
                                 status="accepted", guest_id=guest.id))
            db.flush()
        if db.query(Review).filter(Review.booking_reference == reference).first() is None:
            db.add(Review(booking_reference=reference, place_id=place.id, guest_id=guest.id, stars=stars, text=text))
    db.flush()
    update_rating(db, place)
    db.commit()


def add_car(db, host) -> None:
    """A car in Hama, like the test farm, so a car can be delivered to a stay there."""
    from .features.services.cars import CarIn, _apply
    from .features.services.models import ServiceListing

    car = db.get(ServiceListing, CAR_ID) or ServiceListing(id=CAR_ID, service="car_rental", position=10_000)
    car.owner_id, car.status = host.id, "live"
    _apply(car, CarIn(
        make="Hyundai", model="Tucson", category="suv", seats=5, gearbox="automatic", fuel="diesel", ac=True, year=2019,
        driver_price=20, driver_languages=["ar", "en", "fr"], deposit=300, airport_fees={"damascus": 20}, stay_fee=5,
        city="hama", price=55,
        title={"en": "Test car: Hyundai Tucson", "ar": "سيارة تجريبية: هيونداي توسان", "fr": "Voiture de test : Hyundai Tucson", "de": "Testauto: Hyundai Tucson"},
        area={"en": "Orontes riverside, Hama", "ar": "ضفاف العاصي، حماة", "fr": "Bords de l'Oronte, Hama", "de": "Am Orontes, Hama"},
        about={"en": "A car owned by host@demo.test, for testing car rental.", "ar": "سيارة يملكها host@demo.test لتجربة تأجير السيارات."},
    ))
    db.add(car)
    db.commit()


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
        add_reviews(db, users["guest"], place)
        add_car(db, users["host"])
    print("Ready. Password for all three: demo12345")
    for email, _, role, _ in ACCOUNTS:
        print(f"  {role:5}  {email}")
    print(f"  listing: #/place/{LISTING_ID}")
    print(f"  car:     #/car/{CAR_ID}")


if __name__ == "__main__":
    main()
