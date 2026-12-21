"""BE3 day-use hours: the "start before end" rule is checked only when one request carries BOTH hours. A later edit
that sends one hour (the normal case for a form that changes one field) can leave start after end, and a place
can offer day use with no hours at all, which guests then see as "null to null".
Run: python docs/audits/repro/BE3-12.py   (fails today; passes when every saved place has start < end or no day use)."""
from datetime import timedelta

import _be3_env as env

client = env.make_client()
from helpers import account  # noqa: E402

from app.clock import syria_today  # noqa: E402

account(client, "host@example.com")
body = {"type": "farm", "city": "hama", "name": {"en": "Day farm"}, "price": 50, "max_guests": 6,
        "day_use_price": 30, "day_start": "10:00", "day_end": "20:00"}
place = client.post("/api/host/places", json=body).json()
url = f"/api/host/places/{place['id']}"
assert client.post(url + "/publish").status_code == 200

changed = client.patch(url, json={"day_end": "09:00"})  # only one field sent, as an edit form does
print("PATCH day_end=09:00 ->", changed.status_code, "hours now", changed.json()["day_start"], "to", changed.json()["day_end"])
sent_both = client.patch(url, json={"day_start": "21:00", "day_end": "09:00"})
print("PATCH both, start after end ->", sent_both.status_code, "(refused: the rule works when both are sent)")

no_hours = client.post("/api/host/places", json={**body, "name": {"en": "No hours"}, "day_start": None, "day_end": None}).json()
assert client.post(f"/api/host/places/{no_hours['id']}/publish").status_code == 200
day = syria_today() + timedelta(days=5)
quote = client.post("/api/quotes", json={"place_id": no_hours["id"], "check_in": str(day), "kind": "day", "guests": 2})
print("day-use quote for a place with no hours ->", quote.status_code, "day_start", quote.json().get("day_start"), "day_end", quote.json().get("day_end"))

after = client.get(url).json()
assert after["day_start"] < after["day_end"], f"BUG: saved day use from {after['day_start']} to {after['day_end']}"
assert quote.status_code != 200 or quote.json()["day_start"], "BUG: day use offered without hours"
