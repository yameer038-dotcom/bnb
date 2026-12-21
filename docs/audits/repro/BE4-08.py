"""BE4-08: the "30 failed logins an hour from one address" limit is really about 30 per 15 minutes.

trust.record_login deletes every failure older than LOGIN_WINDOW (15 minutes) each time it records a new one, but
trust.guard_login counts one address's failures over the last HOUR. The rows of minutes 16 to 60 are gone before they can be
counted, so a script that tries 29 passwords every 16 minutes (116 an hour, on different emails) is never stopped.

The script plays four rounds of 29 failed logins from one address, 16 simulated minutes apart (it moves the stored times back).
Exit 0 = blocked before 100 failures in the hour, exit 1 = never blocked."""
import logging, sys
from datetime import timedelta
from fastapi.testclient import TestClient
from _be4_env import make_client
from app.db import SessionLocal
from app.features.trust import LoginFailure
from app.main import app

logging.disable(logging.CRITICAL)
with make_client():
    sprayer = TestClient(app, client=("203.0.113.50", 5000))
    failures, blocked_at = 0, None
    for round_no in range(4):
        for n in range(29):
            r = sprayer.post("/api/auth/login", json={"email": f"victim{round_no}-{n}@example.com", "password": "Password1"})
            if r.status_code == 429 and blocked_at is None:
                blocked_at = failures
            failures += r.status_code == 401
        with SessionLocal() as db:   # 16 minutes pass
            for row in db.query(LoginFailure):
                row.at -= timedelta(minutes=16)
            db.commit()
    with SessionLocal() as db:
        kept = db.query(LoginFailure).count()
    print(f"{failures} failed logins from one address in 48 simulated minutes; first 429 after: {blocked_at}; rows kept: {kept}")
    sys.exit(0 if blocked_at is not None and failures <= 100 else 1)
