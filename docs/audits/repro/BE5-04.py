"""BE5-04: the admin payment filter for services runs after LIMIT 500 (same cause as BE1-06, which was fixed for stays only)."""
from _be5_env import make_client

from datetime import datetime, timedelta, timezone  # noqa: E402

from app.db import SessionLocal  # noqa: E402
from app.features.services.models import ServiceBooking  # noqa: E402
from tests.helpers import account, admin  # noqa: E402

with make_client() as client:
    account(client, "guest@example.com", role="guest")
    me = client.get("/api/auth/me").json()["id"]
    now = datetime.now(timezone.utc)
    start = (now + timedelta(days=30)).date()
    row = dict(service="car_rental", listing_id="car-ex-001", guest_id=me, start_date=start, end_date=start + timedelta(days=2),
               details={}, total=60.0, pay_now=6.0, status="pending")
    with SessionLocal() as db:
        # one OLD wallet booking that waits for the admin's check ...
        db.add(ServiceBooking(reference="DEMO-OLDWALLET", pay_method="shamcash", transaction_number="555",
                              created_at=now - timedelta(days=5), **row))
        # ... and 500 NEWER card bookings (card payments are simulated and never need a check)
        db.add_all(ServiceBooking(reference=f"DEMO-CARD{i:04d}", pay_method="card", created_at=now - timedelta(minutes=i), **row)
                   for i in range(500))
        db.commit()
    admin(client)
    counted = client.get("/api/admin/overview").json()["payments_to_check"]
    listed = client.get("/api/admin/service-bookings", params={"payment": "unpaid"}).json()
    print("overview says payments to check:", counted, "| the list for payment=unpaid has", len(listed), "row(s)")
    assert counted == 1
    assert [b["reference"] for b in listed] == ["DEMO-OLDWALLET"], "the payment waiting for a check is not in the admin's list"
    print("PASS")
