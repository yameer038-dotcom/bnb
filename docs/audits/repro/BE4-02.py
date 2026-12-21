"""BE4-02: the "5 tries" limit on one-time codes is a read-modify-write, so parallel guesses all count as one try.

trust._check_code reads row.tries, spends ~50 ms in scrypt, then writes tries = old + 1. Requests that overlap all read the
same number and all write the same number: 40 guesses at the same moment cost the attacker ONE try. The password-reset code
(6 digits) protects an account and /api/auth/reset has no other limit.

The script sends 40 wrong reset codes at once. A correct limit lets 5 of them be judged and answers "bad_code" at most 5
times (the others "too_many_tries" or the 429 of a rate limit). Exit 0 = limit holds, exit 1 = bypassed."""
import logging, re, sys, threading
from _be4_env import make_client
from app.features import notify
from app.features.trust import OneTimeCode
from app.db import SessionLocal
from tests.helpers import account

logging.disable(logging.CRITICAL)  # the log backend prints the codes
with make_client(raise_errors=False) as client:
    account(client, "victim@example.com", role="guest")
    client.cookies.clear()
    client.post("/api/auth/forgot", json={"email": "victim@example.com"})
    real = [m for m in notify.outbox if m.to == "victim@example.com"][-1].text
    real_code = re.search(r"\b(\d{6})\b", real).group(1)
    wrong = [f"{n:06d}" for n in range(40) if f"{n:06d}" != real_code]

    answers = []
    start = threading.Barrier(len(wrong))

    def guess(code):
        start.wait()
        r = client.post("/api/auth/reset", json={"email": "victim@example.com", "code": code, "password": "attacker chose this"})
        answers.append((r.status_code, r.json().get("detail")))

    threads = [threading.Thread(target=guess, args=(c,)) for c in wrong]
    [t.start() for t in threads]; [t.join() for t in threads]

    judged = sum(1 for a in answers if a == (400, "bad_code"))
    with SessionLocal() as db:
        tries = db.query(OneTimeCode).one().tries
    print(f"{len(wrong)} wrong guesses at once -> {judged} were judged wrong (limit is 5); tries recorded in the database: {tries}")
    # after this burst the code still accepts 4 more tries; the right code still works
    after = client.post("/api/auth/reset", json={"email": "victim@example.com", "code": real_code, "password": "the real owner"})
    print("the right code afterwards:", after.status_code, after.json())
    sys.exit(0 if judged <= 5 else 1)
