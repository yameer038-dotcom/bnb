"""BE3 expiry: a wallet request is kept past 48 hours only while the payment waits for the admin. The 48 hours are
counted from created_at, and the admin's "confirmed" does not restart them. An admin who confirms the transfer on
day 3 (a weekend, a busy week) therefore hands the host a request that is already "too old": the next run of the
job (every 30 minutes, and at the start of every host answer) turns it into `expired` before the host can answer.
Run: python docs/audits/repro/BE3-02.py   (fails today; passes when the host still gets 48 hours after the confirmation)."""
from datetime import datetime, timedelta, timezone

import _be3_env as env

client = env.make_client()
from helpers import account, admin, live_place, sign_in, wallet_book  # noqa: E402

from app.db import SessionLocal  # noqa: E402
from app.expiry import expire_stale  # noqa: E402
from app.models import BookingRecord  # noqa: E402

account(client, "host@example.com")
place_id = live_place(client)
account(client, "guest@example.com", role="guest")
reference = wallet_book(client, place_id, start_in_days=10, number="555").json()["reference"]

with SessionLocal() as db:  # the guest asked 72 hours ago and the admin was busy
    db.get(BookingRecord, reference).created_at = datetime.now(timezone.utc) - timedelta(hours=72)
    db.commit()
with SessionLocal() as db:
    print("after 72 h waiting for the admin: closed by the job:", expire_stale(db), "(kept, as designed)")

admin(client)
confirmed = client.post(f"/api/admin/bookings/{reference}/payment", json={"status": "confirmed"})
print("admin confirms the transfer:", confirmed.status_code, confirmed.json()["payment_status"], confirmed.json()["status"])

with SessionLocal() as db:
    closed = expire_stale(db)  # the 30-minute job, a minute after the confirmation
    print("next run of the job closed:", closed, "request ->", db.get(BookingRecord, reference).status)

sign_in(client, "host@example.com")
answer = client.post(f"/api/host/requests/{reference}/accept")
print("host tries to accept:", answer.status_code, answer.json())
assert answer.status_code == 200, "BUG: a request whose payment was just confirmed is already expired, the host never gets to answer"
