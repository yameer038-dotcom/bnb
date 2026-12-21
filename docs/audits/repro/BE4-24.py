"""BE4-24: the alert for a day-use request says "from <day> to <next day>", as if it were an overnight stay.

A day-use booking is stored with check_out = the next day (models.py), and trust._request_alert / _answer_alert-style texts print
"{check_in} to {check_out}" without looking at booking.kind. The host reads that a guest wants two days and "N guests" for a
single day visit; an answer to the guest names the same wrong range.

Exit 0 = the alert shows one day, exit 1 = it shows a range ending the next day."""
import logging, sys
from datetime import timedelta
from _be4_env import make_client
from app.clock import syria_today
from app.features import notify
from tests.helpers import account, live_place

logging.disable(logging.CRITICAL)
with make_client() as client:
    account(client, "host@example.com")
    place = live_place(client, price=50)
    client.patch(f"/api/host/places/{place}", json={"day_use_price": 40, "day_start": "10:00", "day_end": "20:00"})
    account(client, "guest@example.com", role="guest")
    notify.outbox.clear()
    day = syria_today() + timedelta(days=5)
    r = client.post("/api/bookings", json={"place_id": place, "check_in": str(day), "guests": 4, "kind": "day", "pay_method": "card"})
    print("booked day use:", r.status_code, {k: v for k, v in r.json().items() if k in ("check_in", "check_out", "kind", "nights")})
    text = notify.outbox[-1].text.splitlines()[0]
    print("alert to the host:", text)
    sys.exit(0 if str(day + timedelta(days=1)) not in text else 1)
