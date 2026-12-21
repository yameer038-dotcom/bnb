"""BE3 rate limits: `require()` counts a hit on the per-address limit even when the per-account limit already
refused the request. One person who keeps pressing "Book" after their own limit used up the whole address's
allowance, so everybody behind the same address (a cafe, an office, a mobile carrier) is refused too.
Run: python docs/audits/repro/BE3-11.py   (fails today; passes when a refused request counts nowhere)."""
from datetime import timedelta

import _be3_env as env

client = env.make_client()
from helpers import account  # noqa: E402

from app.clock import syria_today  # noqa: E402

past = str(syria_today() - timedelta(days=1))
body = {"place_id": "courtyard-house", "check_in": past, "check_out": past, "guests": 2, "pay_method": "card"}

account(client, "a@example.com", role="guest")
codes = [client.post("/api/bookings", json=body).status_code for _ in range(40)]
print("account A, 40 presses:", {c: codes.count(c) for c in sorted(set(codes))}, "(booking allows 20 an hour per account, 40 per address)")

account(client, "b@example.com", role="guest")  # another person, same address
answer = client.post("/api/bookings", json=body)
print("account B, first press:", answer.status_code, answer.json())
assert answer.status_code != 429, "BUG: B is refused although B has done nothing and the address has had only 20 allowed requests"
