"""BE5-02: a wallet payment that the admin confirms after the request is 48 hours old makes the request expire
before the host can answer it (the 48 hours are counted from the booking time, not from the payment check)."""
from _be5_env import make_client

from datetime import datetime, timedelta, timezone  # noqa: E402

from app.db import SessionLocal  # noqa: E402
from app.features.services.models import ServiceBooking  # noqa: E402
from tests.helpers import account, admin, sign_in  # noqa: E402
from tests.test_services import live_car, rent  # noqa: E402

with make_client() as client:
    account(client, "host@example.com")
    car_id = live_car(client)
    account(client, "guest@example.com", role="guest")
    reference = rent(client, car_id, start=20, days=2, pay_method="shamcash", transaction_number="777").json()["reference"]
    with SessionLocal() as db:  # the admin was slow: the request is 50 hours old when the payment is checked
        db.get(ServiceBooking, reference).created_at = datetime.now(timezone.utc) - timedelta(hours=50)
        db.commit()
    admin(client)
    paid = client.post(f"/api/admin/service-bookings/{reference}/payment", json={"status": "confirmed"})
    print("admin confirms the payment:", paid.status_code, paid.json()["payment_status"])
    sign_in(client, "host@example.com")
    answer = client.post(f"/api/services/requests/{reference}/accept")
    print("host accepts one minute later:", answer.status_code, answer.json())
    sign_in(client, "guest@example.com")
    print("guest sees:", [t["status"] for t in client.get("/api/services/trips").json() if t["reference"] == reference])
    assert answer.status_code == 200, "the host never had a chance to answer a request whose payment was just confirmed"
    print("PASS")
