"""BE4-06: providers of rides, tours, cars and tickets are never told about a new request, and their guests are never told the answer.

trust._collect_alerts watches only BookingRecord (stays). A ServiceBooking (car, ride, guide, event) is saved and accepted or
declined without any message, so a driver finds out about a ride tomorrow morning only by opening the app (OPS-03 queue and live
providers do nothing for them). Compare: the same flow on a stay sends the host a WhatsApp or an email at once.

Exit 0 = the driver is alerted when a ride is requested, exit 1 = silence."""
import logging, sys
from _be4_env import make_client
from app.features import notify
from tests.helpers import account
from tests.test_more_services import DRIVER, day, listing

logging.disable(logging.CRITICAL)
with make_client() as client:
    account(client, "driver@example.com")
    me = client.get("/api/auth/me").json()["id"]
    driver = listing("transport", DRIVER, owner=me)
    account(client, "guest@example.com", role="guest")
    notify.outbox.clear()
    ride = {"driver_id": driver, "date": day(5), "time": "09:00", "start": "airport_damascus", "end": "damascus", "passengers": 2,
            "flight": "RB 442", "pay_method": "card"}
    r = client.post("/api/transport/bookings", json=ride)
    print("ride requested:", r.status_code, "| messages sent to the driver:", len([m for m in notify.outbox if m.to in ("driver@example.com",) or m.channel == "whatsapp"]))
    sys.exit(0 if notify.outbox else 1)
