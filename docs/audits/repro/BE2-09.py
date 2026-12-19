"""BE2-11: when a tick expires (12 months) the host can send it again without a new video call: the old slot still counts."""
from _env import make_client, ROOT  # noqa
from datetime import datetime, timedelta, timezone
from tests.helpers import account
from app.db import SessionLocal
from app.features.verification import Verification
from app.models import User

with make_client() as client:
    account(client, "host@example.com")
    now = datetime.now(timezone.utc)
    with SessionLocal() as db:
        row = db.get(Verification, db.query(User).filter(User.email == "host@example.com").one().id)
        row.verified_at, row.call_slot = now - timedelta(days=400), now - timedelta(days=400)
        row.files = {"id_front": "a.png", "id_back": "b.png", "selfie": "c.png", "home_proof": "d.png"}
        row.home_proof_type = "title_deed"
        row.offers = ["home"]
        db.commit()
    out = client.get("/api/verification").json()
    print("status:", out["status"], "reason:", out["reason"], "steps:", out["steps"], "call_slot:", out["call_slot"])
    sent = client.post("/api/verification/send")
    print("send:", sent.status_code, sent.json().get("status"), "call_slot sent to admin:", sent.json().get("call_slot"))
    assert not out["steps"]["call"], "a year-old video call counts as the call for the new check"
    print("PASS")
