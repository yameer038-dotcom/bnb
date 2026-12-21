"""BE4-10: a host renewing an expired tick loses the photos they upload, within 30 minutes (leftover of BE2-07).

After 12 months the tick is "expired" but the stored status is still "verified" (verification.expired()). _editable() lets the host
upload again, and purge_old_photos deletes the files of every row whose status is "verified" or "removed" and whose decision is more
than 30 days old, so the scheduled job (every 30 minutes) and any admin opening the queue delete the renewal photos before the host
presses Send. BE2-07 fixed only the "needs_fix" status.

Exit 0 = the new photos survive the clean-up, exit 1 = they are deleted."""
import logging, sys
from datetime import datetime, timedelta, timezone
from _be4_env import make_client
from app.db import SessionLocal
from app.expiry import purge_old_data
from app.features.verification import Verification, private_dir
from tests.helpers import account

logging.disable(logging.CRITICAL)
JPEG = b"\xff\xd8\xff\xe0" + b"0" * 200
with make_client() as client:
    account(client, "host@example.com")                    # a verified host
    me = client.get("/api/auth/me").json()["id"]
    long_ago = datetime.now(timezone.utc) - timedelta(days=400)
    with SessionLocal() as db:                              # the tick was given 400 days ago, the old photos were deleted long ago
        row = db.get(Verification, me)
        row.verified_at = row.decided_at = long_ago
        db.commit()
    print("status shown to the host:", client.get("/api/verification").json()["status"], "(the stored status is still 'verified')")
    client.put("/api/verification/consent")
    for slot in ("id_front", "id_back", "selfie"):
        assert client.put(f"/api/verification/files/{slot}", content=JPEG).status_code == 200
    with SessionLocal() as db:
        names = list(db.get(Verification, me).files.values())
        purge_old_data(db)                                  # what the scheduled job runs, every 30 minutes
        left = [n for n in names if (private_dir() / n).exists()]
    print(f"photos uploaded: {len(names)}, still there after the next clean-up: {len(left)}; the host's 'id' step is now:",
          client.get("/api/verification").json()["steps"]["id"])
    sys.exit(0 if len(left) == len(names) else 1)
