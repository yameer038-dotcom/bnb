"""BE4-05: a provider outage on one channel blocks the alerts of every other channel (and all new ones).

notify.deliver_due loads the 50 oldest unsent rows, skips the ones whose retry time is still in the future, and never looks
further. With 50 WhatsApp alerts waiting for their retry (the backoff lasts about 2.7 hours), a new email alert, a different
channel that works, is never even loaded.

Exit 0 = the email goes out at once, exit 1 = it waits behind the failing rows."""
import logging, os, sys
from datetime import datetime, timedelta, timezone
from _be4_env import make_client
from app.db import SessionLocal
from app.features import notify
from app.features.notify import QueuedMessage

os.environ["NOTIFY_BACKEND"] = "live"
os.environ.update(SMTP_HOST="smtp.invalid", SMTP_FROM="hello@syriabnb.invalid", WHATSAPP_TOKEN="t", WHATSAPP_PHONE_ID="1")
logging.disable(logging.CRITICAL)  # 250 "could not send" lines are not the point
emails = []


def whatsapp_is_down(to, text):
    raise RuntimeError("WhatsApp is down")


notify._LIVE["whatsapp"] = whatsapp_is_down
notify._LIVE["email"] = lambda to, text: emails.append(to)

with make_client():
    now = datetime.now(timezone.utc)
    with SessionLocal() as db:
        for n in range(50):
            notify.enqueue(db, "whatsapp", f"+96393300{n:04d}", f"request {n}")
        db.commit()
        notify.deliver_due(db, now)  # the first try of each fails; the next try is due in 30 seconds or more
        notify.enqueue(db, "email", "guest@example.com", "Your request was accepted")  # row 51: a channel that works
        db.commit()

        notify.deliver_due(db, now + timedelta(seconds=10))
        print("email sent 10 seconds later :", len(emails) == 1)
        for minutes in (1, 5, 20, 60):
            notify.deliver_due(db, now + timedelta(minutes=minutes))
        print("email sent after 1 hour     :", len(emails) == 1)
        sent_at = None
        for minutes in range(60, 400, 5):
            notify.deliver_due(db, now + timedelta(minutes=minutes))
            if emails:
                sent_at = minutes
                break
        print("the email finally went out  :", f"{sent_at} minutes after it was queued" if sent_at else "never")

sys.exit(0 if sent_at is not None and sent_at < 5 else 1)
