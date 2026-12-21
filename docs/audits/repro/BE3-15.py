"""BE3 input checks: (1) an e-mail address is accepted with a line break, a tab or a second "@" inside it (the check only
looks for a space), and such an address is stored and used for alerts; (2) "booking for someone else" accepts a phone
number made of characters such as "²" (str.isdigit() is true for them), which then becomes the "WhatsApp" number shown to
the host. Run: python docs/audits/repro/BE3-15.py   (fails today; passes when both are refused with a 4xx)."""
from datetime import timedelta

import _be3_env as env

client = env.make_client()
from helpers import account  # noqa: E402

from app.clock import syria_today  # noqa: E402
from app.features.handover import whatsapp_digits  # noqa: E402

body = {"password": "longenough", "name": "A", "role": "guest", "accept_terms": True}
accepted = []
for email in ("ab\ncd@b.co", "ab\tcd@b.co", "a@b.co@c.de", "a@b..co"):
    client.cookies.clear()
    code = client.post("/api/auth/signup", json={**body, "email": email}).status_code
    print(f"signup with {email!r:16} -> {code}")
    accepted += [email] if code == 201 else []

account(client, "guest@example.com", role="guest")
start = syria_today() + timedelta(days=10)
booking = {"place_id": "courtyard-house", "check_in": str(start), "check_out": str(start + timedelta(days=2)), "guests": 2,
           "pay_method": "card", "for_name": "Mother", "for_phone": "\u00b2\u00b2\u00b2\u00b2\u00b2\u00b2\u00b2\u00b2"}
code = client.post("/api/bookings", json=booking).status_code
print("booking for someone else with phone '\\u00b2' x8 ->", code, "| whatsapp digits would be", ascii(whatsapp_digits(booking["for_phone"])))
assert not accepted and code != 201, f"BUG: bad e-mail addresses {accepted} or a phone of '\\u00b2' signs were accepted"
