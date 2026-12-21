"""BE4-11: "delete my account" keeps the free text a person typed into ride and tour bookings.

account_data.delete_account clears for_name and for_phone of the bookings it keeps, but a ride's "note" (where exactly to meet:
a hotel and room, a phone number), its flight number, and a tour's "meeting" place stay in service_bookings.details. The
privacy text says everything personal goes and only the money record stays.

Exit 0 = nothing the person typed is left, exit 1 = it is still in the database."""
import logging, sys
from _be4_env import make_client
from app.db import SessionLocal
from app.features.services.models import ServiceBooking
from tests.helpers import account
from tests.test_more_services import DRIVER, GUIDE, day, listing

logging.disable(logging.CRITICAL)
with make_client() as client:
    driver, guide = listing("transport", DRIVER), listing("guides", GUIDE, price=70)
    account(client, "guest@example.com", role="guest")
    ride = {"driver_id": driver, "date": day(5), "time": "23:40", "start": "airport_damascus", "end": "damascus", "passengers": 2,
            "flight": "RB 442", "note": "Hotel Sheraton room 412, call Samer on 0944 123 456", "pay_method": "card"}
    r1 = client.post("/api/transport/bookings", json=ride)
    tour = {"guide_id": guide, "date": day(6), "length": "full", "people": 2, "city": "palmyra", "meeting": "Lobby of the Zenobia hotel",
            "pay_method": "card"}
    r2 = client.post("/api/guides/bookings", json=tour)
    print("booked:", r1.status_code, r2.status_code)
    for ref in (r1.json()["reference"], r2.json()["reference"]):
        assert client.post(f"/api/services/trips/{ref}/cancel").status_code == 200
    assert client.request("DELETE", "/api/account", json={"password": "long enough"}).status_code == 200
    with SessionLocal() as db:
        left = [b.details for b in db.query(ServiceBooking)]
    print("details still stored after the account was deleted:")
    for d in left:
        print("  ", {k: v for k, v in d.items() if k in ("note", "flight", "meeting")})
    sys.exit(0 if not any(d.get("note") or d.get("meeting") or d.get("flight") for d in left) else 1)
