"""BE3 requests.decide: the "is it still pending?" check is made BEFORE the lock, and the new status is written inside
the lock without looking again. Two answers sent at the same moment (Accept in one tab, Decline in another, or a second
person using the host's account) both get 200, and the one that writes last wins: the guest may see "accepted" while the
host's screen said "declined". Forced here with a barrier so that both have read "pending" before either writes.
Run: python docs/audits/repro/BE3-13.py   (fails today; passes when the second answer gets 409 not_pending)."""
import threading

import _be3_env as env

client = env.make_client()
from helpers import account, book, live_place, sign_in  # noqa: E402

from app import requests as requests_module  # noqa: E402
from app.db import SessionLocal  # noqa: E402
from app.models import BookingRecord  # noqa: E402

account(client, "host@example.com")
place_id = live_place(client)
account(client, "guest@example.com", role="guest")
reference = book(client, place_id, start_in_days=10, nights=2).json()["reference"]
sign_in(client, "host@example.com")

gate = threading.Barrier(2, timeout=10)
real = requests_module.expire_stale


def wait_then_run(*args, **kwargs):
    result = real(*args, **kwargs)
    try:
        gate.wait()  # both answers have cleaned up and are about to read the request
    except threading.BrokenBarrierError:
        pass
    return result


requests_module.expire_stale = wait_then_run
answers = {}


def send(action):
    answers[action] = client.post(f"/api/host/requests/{reference}/{action}").status_code


threads = [threading.Thread(target=send, args=(a,)) for a in ("accept", "decline")]
for t in threads:
    t.start()
for t in threads:
    t.join()
requests_module.expire_stale = real
with SessionLocal() as db:
    final = db.get(BookingRecord, reference).status
print("answers:", answers, "-> final status:", final)
assert sorted(answers.values()) != [200, 200], "BUG: both Accept and Decline were told 200 for one request"
