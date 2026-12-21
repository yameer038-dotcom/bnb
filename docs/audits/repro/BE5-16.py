"""BE5-16: GET /api/services/handover has LIMIT 500 and no ORDER BY, so a provider with more than 500 accepted bookings
loses the contact of the newest ones (and the list also holds every old booking for ever)."""
from _be5_env import make_client

from datetime import datetime, timedelta, timezone  # noqa: E402

from app.db import SessionLocal  # noqa: E402
from app.features.services.models import ServiceBooking, ServiceListing  # noqa: E402
from tests.helpers import account, sign_in  # noqa: E402
from tests.test_more_services import DRIVER, listing  # noqa: E402

with make_client() as client:
    account(client, "driver@example.com")
    driver_id = client.get("/api/auth/me").json()["id"]
    ride = listing("transport", DRIVER, owner=driver_id)
    account(client, "guest@example.com", role="guest")
    guest_id = client.get("/api/auth/me").json()["id"]
    now = datetime.now(timezone.utc)
    day = (now + timedelta(days=3)).date()
    base = dict(service="transport", listing_id=ride, guest_id=guest_id, details={}, total=25.0, pay_now=2.5, pay_method="card", status="accepted")
    with SessionLocal() as db:
        # 500 old accepted rides of last year, then the newest one (tomorrow's ride)
        old = now.date() - timedelta(days=400)
        db.add_all(ServiceBooking(reference=f"DEMO-OLD{i:04d}", start_date=old, end_date=old + timedelta(days=1),
                                  created_at=now - timedelta(days=500 - i % 50), **base) for i in range(500))
        db.add(ServiceBooking(reference="DEMO-NEWEST", start_date=day, end_date=day + timedelta(days=1), created_at=now, **base))
        db.commit()
    sign_in(client, "driver@example.com")
    contacts = client.get("/api/services/handover").json()
    refs = {c["reference"] for c in contacts}
    print("contacts returned:", len(contacts), "| includes tomorrow's ride:", "DEMO-NEWEST" in refs)
    assert "DEMO-NEWEST" in refs, "the newest accepted booking is cut by LIMIT 500 (no order, no date filter)"
    print("PASS")
