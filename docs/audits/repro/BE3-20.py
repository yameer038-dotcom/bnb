"""BE3 duplicate check (MON-05): the retry of a request whose answer was lost only finds the first booking while it is
still "pending". If the host accepted in the meantime, the retry goes through the date check first and fails with
409 dates_taken: the guest is told the dates are gone although they are the guest's own, accepted booking.
Run: python docs/audits/repro/BE3-20.py   (fails today; passes when the retry gets the accepted booking back)."""
from datetime import timedelta

import _be3_env as env

client = env.make_client()
from helpers import account, live_place, sign_in  # noqa: E402

from app.clock import syria_today  # noqa: E402

account(client, "host@example.com")
place_id = live_place(client)
account(client, "guest@example.com", role="guest")
start = syria_today() + timedelta(days=10)
body = {"place_id": place_id, "check_in": str(start), "check_out": str(start + timedelta(days=2)), "guests": 2, "pay_method": "card"}
first = client.post("/api/bookings", json=body)  # the answer is lost on the way back
sign_in(client, "host@example.com")
client.post(f"/api/host/requests/{first.json()['reference']}/accept")
sign_in(client, "guest@example.com")
retry = client.post("/api/bookings", json=body)
print("first:", first.status_code, "| host accepts | retry:", retry.status_code, retry.json())
assert retry.status_code == 201 and retry.json()["reference"] == first.json()["reference"], "BUG: the guest's own accepted booking blocks the guest's retry"
