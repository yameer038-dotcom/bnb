"""BE2-12: notify.outbox (every message, with its code or text, in memory) is never trimmed."""
from _env import make_client, ROOT  # noqa
from app.features import notify
for i in range(10_000):
    notify.send("sms", "+963900000000", f"Your code is {i:06d}")
print("messages held in memory:", len(notify.outbox))
assert len(notify.outbox) < 1000, "outbox grows for ever in the only backend that exists (log)"
print("PASS")
