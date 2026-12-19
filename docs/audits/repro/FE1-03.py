"""FE1-03: the booking page prints "Nights: N x price" next to the total, but the server's quote.price is the
base price and quote.nights is 0 for day use. Booking.jsx line 183: {t.nights}: {quote.nights} x {money(quote.price)}.
Run: python docs/audits/repro/FE1-03.py   (exit 1 = bug present; passes once Booking.jsx stops using nights x price)
"""
import re, sys
from datetime import date, timedelta
from pathlib import Path
sys.path.insert(0, str(Path(__file__).parent))
from _fe1_env import ROOT, make_client

sys.path.insert(0, str(ROOT / "backend"))
client = make_client()
with client:
    from tests.helpers import account, live_place
    account(client, "host@example.com")
    pid = live_place(client, price=50)
    assert client.patch(f"/api/host/places/{pid}", json={"weekend_price": 80, "day_use_price": 40, "day_start": "10:00", "day_end": "18:00"}).status_code == 200
    d = date.today() + timedelta(days=7)
    while d.weekday() != 4:          # a Friday (Syria's weekend is Friday and Saturday)
        d += timedelta(days=1)
    q = client.post("/api/quotes", json={"place_id": pid, "check_in": str(d), "check_out": str(d + timedelta(days=2)), "guests": 2, "kind": "night"}).json()
    print("Fri+Sat stay: nights", q["nights"], "x price", q["price"], "=", q["nights"] * q["price"], "but total", q["total"])
    day = client.post("/api/quotes", json={"place_id": pid, "check_in": str(d), "guests": 2, "kind": "day"}).json()
    print("day use: nights", day["nights"], "x price", day["price"], "=", day["nights"] * day["price"], "but total", day["total"])
    wrong = q["nights"] * q["price"] != q["total"] or day["nights"] * day["price"] != day["total"]

src = (ROOT / "frontend/src/pages/Booking.jsx").read_text(encoding="utf8")
shown = re.search(r"quote\.nights\} × \{money\(quote\.price\)", src) is not None
print("Booking.jsx still prints nights x price:", shown)
if wrong and shown:
    print("BUG PRESENT")
    sys.exit(1)
print("ok")
