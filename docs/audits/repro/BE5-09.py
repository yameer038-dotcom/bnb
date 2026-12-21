"""BE5-09: sending the same request again with a NEW transfer number returns the OLD booking (even a rejected one)
and drops the new number, but the answer looks like a normal 201."""
from _be5_env import make_client

from app.db import SessionLocal  # noqa: E402
from app.features.services.models import ServiceBooking  # noqa: E402
from tests.helpers import account, admin, sign_in  # noqa: E402
from tests.test_services import live_car, rent  # noqa: E402

with make_client() as client:
    account(client, "host@example.com")
    car_id = live_car(client)
    account(client, "guest@example.com", role="guest")
    first = rent(client, car_id, start=20, days=2, pay_method="shamcash", transaction_number="111").json()["reference"]
    admin(client)
    assert client.post(f"/api/admin/service-bookings/{first}/payment", json={"status": "rejected"}).status_code == 200
    sign_in(client, "guest@example.com")
    again = rent(client, car_id, start=20, days=2, pay_method="shamcash", transaction_number="222")
    with SessionLocal() as db:
        stored = db.get(ServiceBooking, again.json()["reference"])
        print("second request:", again.status_code, "same reference as the first:", again.json()["reference"] == first,
              "| payment_status:", stored.payment_status, "| number kept:", stored.transaction_number)
        assert stored.transaction_number == "222" or stored.reference != first, "the new transfer number was thrown away"
    print("PASS")
