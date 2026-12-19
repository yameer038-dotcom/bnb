"""BE2-07: an admin opening the queue deletes the photos a host uploaded AFTER the old decision (status needs_fix)."""
from _env import make_client, ROOT  # noqa
from datetime import datetime, timedelta, timezone
from pathlib import Path
from tests.helpers import account, admin
from app.db import SessionLocal
from app.features.verification import Verification, private_dir
from app.models import User

PNG = b"\x89PNG\r\n\x1a\n" + b"0" * 50
with make_client() as client:
    account(client, "host@example.com", verified=False)
    client.put("/api/verification/files/id_front", content=PNG)  # status not_started, so no decision yet
    with SessionLocal() as db:
        uid = db.query(User).filter(User.email == "host@example.com").one().id
        row = db.get(Verification, uid)
        # an old fix request, 40 days ago; the host is slowly fixing things
        row.status, row.decided_at, row.reason = "needs_fix", datetime.now(timezone.utc) - timedelta(days=40), "selfie unclear"
        db.commit()
    client.put("/api/verification/files/selfie", content=PNG)  # uploaded today
    have = client.get("/api/verification").json()["have"]
    print("host has:", have)
    admin(client, "admin@example.com")
    client.get("/api/admin/verifications")  # any admin opening the queue runs purge_old_photos
    with SessionLocal() as db:
        files = db.get(Verification, uid).files
    print("after an admin opened the queue:", files, "| files on disk:", len(list(Path(private_dir()).iterdir())))
    assert files, "photos uploaded today were deleted"
    print("PASS")
