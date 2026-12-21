"""BE4-09: ID photos are only deleted for "verified" and "removed" hosts. The page and the privacy text promise "deleted 30 days
after the decision", but a host who was asked to fix something ("needs_fix") and never came back, and a host who uploaded an ID
and never pressed Send (no decision at all), keep their ID card, selfie and papers for ever.

Exit 0 = every ID photo is gone 30 days after the decision (or after the last upload), exit 1 = photos are still there."""
import logging, sys
from datetime import datetime, timedelta, timezone
from _be4_env import make_client
from app.db import SessionLocal
from app.expiry import purge_old_data
from app.features.verification import Verification, private_dir
from tests.helpers import account, admin, sign_in
from tests.test_verification import do_steps

logging.disable(logging.CRITICAL)
with make_client() as client:
    # host A: sent, an admin asked for a fix 60 days ago, never came back
    account(client, "a@example.com", verified=False)
    from tests.helpers import verify_phone
    verify_phone("a@example.com")
    client.post("/api/host/places", json={"type": "farm", "city": "hama", "price": 40, "name": {"en": "Farm"}})
    do_steps(client)
    client.post("/api/verification/send")
    a = client.get("/api/auth/me").json()["id"]
    admin(client)
    client.post(f"/api/admin/verifications/{a}/decide", json={"action": "fix", "reason": "The bill is cut off"})
    # host B: uploaded an ID card and a selfie, never sent anything
    account(client, "b@example.com", verified=False)
    client.put("/api/verification/consent")
    for slot in ("id_front", "id_back", "selfie"):
        client.put(f"/api/verification/files/{slot}", content=b"\xff\xd8\xff\xe0" + b"1" * 100)
    b = client.get("/api/auth/me").json()["id"]

    long_ago = datetime.now(timezone.utc) - timedelta(days=60)
    with SessionLocal() as db:
        for uid in (a, b):
            row = db.get(Verification, uid)
            print(f"host {'A' if uid == a else 'B'}: status={row.status!r} decided_at={'set' if row.decided_at else None} files={len(row.files)}")
        db.get(Verification, a).decided_at = long_ago
        db.commit()
        purge_old_data(db)       # what the scheduled job runs
        left = {uid: len([n for n in (db.get(Verification, uid).files or {}).values() if (private_dir() / n).exists()]) for uid in (a, b)}
    print("ID photos still on disk after the scheduled clean-up:", {"A (needs_fix, 60 days)": left[a], "B (never sent)": left[b]})
    sys.exit(0 if left[a] == 0 and left[b] == 0 else 1)
