"""BE3 duplicate check: sending "the same request" again returns the first booking, and the match ignores the transfer
number. A guest who noticed a typo in the wallet transfer number and sends the booking again with the right number gets
201 and the old reference, but the right number is thrown away; the admin checks the wrong one and rejects it.
Run: python docs/audits/repro/BE3-04.py   (fails today; passes when the corrected number is kept)."""
from datetime import timedelta

import _be3_env as env

client = env.make_client()
from helpers import account  # noqa: E402

from app.clock import syria_today  # noqa: E402
from app.db import SessionLocal  # noqa: E402
from app.models import BookingRecord  # noqa: E402

account(client, "guest@example.com", role="guest")
start = syria_today() + timedelta(days=10)
body = {"place_id": "courtyard-house", "check_in": str(start), "check_out": str(start + timedelta(days=2)),
        "guests": 2, "pay_method": "shamcash", "transaction_number": "1234500"}  # typo: should end ...5000
first = client.post("/api/bookings", json=body)
again = client.post("/api/bookings", json=body | {"transaction_number": "1235000"})
print("first :", first.status_code, first.json()["reference"])
print("again :", again.status_code, again.json()["reference"], "(same reference, looks like success)")
with SessionLocal() as db:
    rows = db.query(BookingRecord).all()
    print("bookings:", len(rows), "number the admin will check:", rows[0].transaction_number)
assert rows[0].transaction_number == "1235000", "BUG: the corrected number was silently dropped"
