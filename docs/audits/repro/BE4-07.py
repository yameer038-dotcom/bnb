"""BE4-07: the code limits are counted per target, never per sender, so (a) one account can make us text any number of
strangers, and (b) a stranger can use up somebody else's codes and lock them out of verifying or resetting.

(a) POST /api/account/phone/code is limited to 3 codes per PHONE per hour. There is no limit per account or per address, and
    PUT /api/account/phone accepts any number nobody has verified yet. One account walks through 60 numbers: 180 messages.
(b) The account of an attacker saves the victim's number (not verified, so allowed) and asks 3 codes; the victim now gets
    429 too_many_codes for an hour. The same with POST /api/auth/forgot (anonymous): 3 requests for the victim's email and the
    victim's own request is silently ignored for an hour (and each new code cancels the one before it).

Exit 0 = both are limited, exit 1 = not."""
import logging, sys
from _be4_env import make_client
from app.features import notify
from tests.helpers import account

logging.disable(logging.CRITICAL)
bad = []

with make_client(raise_errors=False) as client:
    # (a) one account, 60 different strangers
    account(client, "spammer@example.com", role="guest")
    for n in range(60):
        client.put("/api/account/phone", json={"phone": f"+96394000{n:04d}"})
        for _ in range(3):
            client.post("/api/account/phone/code", json={"channel": "sms"})
    texted = len({m.to for m in notify.outbox if m.channel == "sms"})
    print(f"(a) one account made us send {len(notify.outbox)} messages to {texted} different numbers in one minute")
    if len(notify.outbox) > 30:
        bad.append("a")

    # (b) a stranger uses up the victim's codes
    notify.outbox.clear()
    VICTIM = "+963955123456"
    account(client, "attacker@example.com", role="guest")
    client.put("/api/account/phone", json={"phone": VICTIM})
    for _ in range(3):
        client.post("/api/account/phone/code", json={"channel": "sms"})
    account(client, "victim@example.com", role="guest")
    client.put("/api/account/phone", json={"phone": VICTIM})
    r = client.post("/api/account/phone/code", json={"channel": "sms"})
    print("(b) the real owner asks for a code:", r.status_code, r.json())
    if r.status_code == 429:
        bad.append("b")

    # (b2) anonymous: three password-reset requests for the victim's email
    client.cookies.clear()
    notify.outbox.clear()
    for _ in range(3):
        client.post("/api/auth/forgot", json={"email": "victim@example.com"})
    before = len(notify.outbox)
    client.post("/api/auth/forgot", json={"email": "victim@example.com"})  # the victim asks
    print(f"(b2) after 3 anonymous requests, the victim's own request sent {len(notify.outbox) - before} new message (0 = ignored)")
    if len(notify.outbox) == before:
        bad.append("b2")

sys.exit(1 if bad else 0)
