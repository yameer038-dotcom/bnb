"""BE4-04: the same queued message can be sent twice (and again every time a slow send overlaps another delivery run).

In live mode a booking alert is delivered by a background thread right after the booking (trust._queue -> notify.deliver_due)
and by the 30-second loop (expiry.run_outbox_forever -> notify.deliver_due). Both read the rows that are still unsent and
send them one by one; a row is only marked sent AFTER its (slow) send returns, so a second run that starts meanwhile
sends the same row again.

Exit 0 = every message sent once, exit 1 = duplicates."""
import os, sys, threading, time
from datetime import datetime, timezone
from _be4_env import make_client
from app.db import SessionLocal
from app.features import notify

os.environ["NOTIFY_BACKEND"] = "live"
os.environ["SMTP_HOST"], os.environ["SMTP_FROM"] = "smtp.invalid", "hello@syriabnb.invalid"
sent = []


def slow_provider(to, text):  # a mail server that takes half a second
    time.sleep(0.5)
    sent.append(to)


notify._LIVE["email"] = slow_provider

with make_client():
    with SessionLocal() as db:
        notify.enqueue(db, "email", "host@example.com", "New booking request DEMO-1")
        db.commit()

    def run():
        with SessionLocal() as db:
            notify.deliver_due(db)

    a = threading.Thread(target=run)           # the thread started right after the booking
    a.start()
    time.sleep(0.1)
    b = threading.Thread(target=run)           # the 30 second loop wakes up while the first send is still running
    b.start()
    a.join(); b.join()

print("one message queued; times it was sent:", len(sent))
sys.exit(0 if len(sent) == 1 else 1)
