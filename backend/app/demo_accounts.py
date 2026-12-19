"""Create test accounts and a hosted listing, for trying bookings by hand.

    python -m app.demo_accounts

Makes (or resets) three accounts, all with the password "demo12345":
- host@demo.test: a host with a confirmed phone, one live listing and one car for rent
- guest@demo.test: a guest with a confirmed phone
- admin@demo.test: an admin, who confirms wallet payments
and bookings dated from today (made up, run again to move them along), so both
dashboards have something on them: on the host's farm a family arriving today, a
paid request the guest made for his mother, a question, and a booking coming up;
for the guest, that family trip (a driver, then the stay) and a trip of his own.
For trying the app on your own computer only.
"""

from .auth import hash_password
from .db import SessionLocal, init_db
from .settings import refuse_in_production
from .models import Place, User

PASSWORD = "demo12345"
ACCOUNTS = [
    ("host@demo.test", "Hiba (host)", "host", "+963911111111"),
    ("guest@demo.test", "Ghassan (guest)", "guest", "+963922222222"),
    ("admin@demo.test", "Admin", "admin", None),
    # A host who sent their papers for the verified tick, so the admin's queue has one to review.
    ("applicant@demo.test", "Samer (applicant)", "host", "+963966666666"),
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


def _stay(db, reference: str, **fields) -> None:
    from .models import BookingRecord

    booking = db.get(BookingRecord, reference) or BookingRecord(reference=reference)
    for key, value in {"transaction_number": "", "payment_status": None, "cancelled_by": None, "kind": "night", **fields}.items():
        setattr(booking, key, value)
    db.add(booking)


def add_trips(db, users, place) -> None:
    """Upcoming bookings for both dashboards, dated from today. The same references every run."""
    from datetime import date, datetime, timedelta, timezone

    from .features.messages import Conversation, Message
    from .features.services.models import ServiceBooking, ServiceListing
    from .features.services.transport import route_price
    from .models import Place

    today, now = date.today(), datetime.now(timezone.utc)
    guest, host = users["guest"], users["host"]
    mother = {"for_name": "Umm Ghassan", "for_phone": "+963933333333"}
    # On the host's farm: a family arriving today (booked without an account) ...
    _stay(db, "DEMO-ARRIVING", place_id=place.id, check_in=today, check_out=today + timedelta(days=3), guests=4,
          pay_method="card", total=150, pay_now=15, status="accepted", guest_id=None,
          for_name="Rami Haddad", for_phone="+963944444444", created_at=now - timedelta(days=6))
    # ... the guest's request for his mother, paid, waiting for the host ...
    _stay(db, "DEMO-FAMILY-STAY", place_id=place.id, check_in=today + timedelta(days=3), check_out=today + timedelta(days=6),
          guests=2, pay_method="card", total=150, pay_now=15, status="pending", guest_id=guest.id,
          created_at=now - timedelta(hours=3), **mother)
    # ... and a confirmed booking later on.
    _stay(db, "DEMO-COMING", place_id=place.id, check_in=today + timedelta(days=10), check_out=today + timedelta(days=12),
          guests=3, pay_method="shamcash", transaction_number="40512", payment_status="confirmed", total=100, pay_now=10,
          status="accepted", guest_id=None, for_name="Maya Khoury", for_phone="+963955555555", created_at=now - timedelta(days=2))
    # The guest's own trip, to the Old City of Damascus.
    if db.get(Place, "courtyard-house"):
        _stay(db, "DEMO-OWN-TRIP", place_id="courtyard-house", check_in=today + timedelta(days=20),
              check_out=today + timedelta(days=23), guests=2, pay_method="card", total=135, pay_now=13.5,
              status="accepted", guest_id=guest.id, created_at=now - timedelta(days=1))
    # A driver takes his mother from Damascus to the farm on the first day.
    driver = db.get(ServiceListing, "ride-ex-001")
    if driver is not None:
        price = route_price(driver, "damascus", "hama") or 60
        ride = db.get(ServiceBooking, "DEMO-FAMILY-RIDE") or ServiceBooking(reference="DEMO-FAMILY-RIDE")
        for key, value in dict(service="transport", listing_id=driver.id, guest_id=guest.id, start_date=today + timedelta(days=3),
                               end_date=today + timedelta(days=4), total=price, pay_now=round(price / 10, 2), pay_method="card",
                               transaction_number="", status="accepted", created_at=now - timedelta(hours=3),
                               details={"time": "10:00", "start": "damascus", "end": "hama", "passengers": 2, "flight": "", "note": ""},
                               **mother).items():
            setattr(ride, key, value)
        db.add(ride)
    db.flush()
    # His question about it, which the host hasn't read yet.
    conversation = db.query(Conversation).filter(Conversation.place_id == place.id, Conversation.guest_id == guest.id).first()
    if conversation is None:
        conversation = Conversation(place_id=place.id, guest_id=guest.id, host_id=host.id)
        db.add(conversation)
        db.flush()
    if not db.query(Message).filter(Message.conversation_id == conversation.id).count():
        db.add(Message(conversation_id=conversation.id, sender_id=guest.id,
                       text="Hello Hiba, my mother arrives with my aunt on the first day. Could they check in after 9 PM?"))
        db.flush()
    conversation.host_read_id = 0
    db.commit()


def _sample_png(path, colour: tuple[int, int, int], face: bool) -> None:
    """A plain drawn card (a sample, not a real document): a coloured card, a photo box, lines."""
    import struct
    import zlib

    width, height = 480, 300
    rows = []
    for y in range(height):
        row = bytearray([0])
        for x in range(width):
            pixel = (236, 229, 214)
            if 20 <= x < 460 and 20 <= y < 280:
                pixel = colour
            if 40 <= x < 170 and 50 <= y < 230:
                pixel = (210, 196, 170)
                if face and ((x - 105) ** 2 + (y - 110) ** 2 < 900 or (40 < y - 150 < 80 and abs(x - 105) < 50)):
                    pixel = (140, 112, 84)
            if 200 <= x < 430 and any(abs(y - line) < 4 for line in (70, 110, 150, 190)):
                pixel = (90, 90, 90)
            row += bytes(pixel)
        rows.append(bytes(row))
    raw = zlib.compress(b"".join(rows))

    def chunk(kind: bytes, data: bytes) -> bytes:
        return struct.pack(">I", len(data)) + kind + data + struct.pack(">I", zlib.crc32(kind + data) & 0xFFFFFFFF)

    path.write_bytes(b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack(">IIBBBBB", width, height, 8, 2, 0, 0, 0))
                     + chunk(b"IDAT", raw) + chunk(b"IEND", b""))


def add_verification(db, users) -> None:
    """The test host has the tick; the applicant waits for review with sample papers and a draft home."""
    from datetime import datetime, timedelta, timezone

    from .features.verification import Verification, free_slots, private_dir

    now = datetime.now(timezone.utc)
    host = db.get(Verification, users["host"].id) or Verification(user_id=users["host"].id)
    host.status, host.offers, host.files = "verified", ["home", "car"], {}
    host.verified_at, host.decided_at = now - timedelta(days=40), now - timedelta(days=40)
    host.checked = ["name_matches", "face_matches", "proof_matches", "call_done"]
    host.history = [{"at": (now - timedelta(days=40)).isoformat(), "by_name": "Admin", "action": "approve"}]
    host.home_proof_type, host.offline = "utility_bill", []
    db.add(host)

    applicant = users["applicant"]
    place = db.get(Place, "p-demo-applicant") or Place(id="p-demo-applicant", position=10_001)
    place.owner_id, place.type, place.city, place.status = applicant.id, "house", "damascus", "draft"
    place.price, place.max_guests, place.bedrooms = 45, 4, 2
    place.name = {"en": "Applicant's courtyard house (not verified yet)", "ar": "بيت عربي لمضيف بانتظار التوثيق"}
    place.where = {"en": "Bab Touma, Damascus", "ar": "باب توما، دمشق"}
    place.about, place.amenities, place.photos = {"en": "A draft home whose host waits for the verified tick."}, ["wifi"], place.photos or []
    db.add(place)
    row = db.get(Verification, applicant.id) or Verification(user_id=applicant.id)
    files = {}
    for slot, colour, face in (("id_front", (199, 214, 202), True), ("id_back", (199, 214, 202), False),
                               ("selfie", (226, 210, 186), True), ("home_proof", (238, 232, 220), False)):
        name = f"demo-{slot}.png"
        _sample_png(private_dir() / name, colour, face)
        files[slot] = name
    row.status, row.files, row.offers, row.home_proof_type = "waiting", files, ["home"], "utility_bill"
    row.call_slot = row.call_slot or free_slots(db)[2]
    row.sent_at, row.decided_at, row.reason, row.verified_at = now - timedelta(days=2), None, None, None
    row.checked, row.offline, row.history = [], [], [{"at": (now - timedelta(days=2)).isoformat(), "by": applicant.id, "action": "sent"}]
    db.add(row)
    db.commit()


def main() -> None:
    refuse_in_production("create demo accounts with a published password")
    init_db()
    with SessionLocal() as db:
        users = {}
        for email, name, role, phone in ACCOUNTS:
            user = db.query(User).filter(User.email == email).first() or User(email=email)
            user.name, user.role, user.password_hash = name, role, hash_password(PASSWORD)
            user.phone, user.phone_verified = phone, phone is not None
            db.add(user)
            users[role if email != "applicant@demo.test" else "applicant"] = user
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
        add_trips(db, users, place)
        add_verification(db, users)
    print("Ready. Password for all three: demo12345")
    for email, _, role, _ in ACCOUNTS:
        print(f"  {role:5}  {email}")
    print(f"  listing: #/place/{LISTING_ID}")
    print(f"  car:     #/car/{CAR_ID}")


if __name__ == "__main__":
    main()
