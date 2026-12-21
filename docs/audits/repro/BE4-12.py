"""BE4-12: rejecting a verified host's request for a NEW kind of offer (say a guide) removes the tick from the home that was
already checked, leaves that home live, and locks the host out.

verification.decide: action "reject" sets status "removed" and clears kept_offers, whatever the host had before. Unlike
verification.remove it does not take the live listings offline, so the home stays bookable with no tick and no list of
affected guests; and because status is "removed", send() answers 403 "removed" until an admin presses "Allow a new request".
(A "fix" answer keeps the old tick, a reject should too: only the new offer was refused.)

Exit 0 = the host keeps the tick on the home, exit 1 = the tick is gone but the home is still live."""
import logging, sys
from _be4_env import make_client
from app.db import SessionLocal
from app.features.verification import Verification, is_verified
from tests.helpers import account, admin, sign_in, live_place
from tests.test_verification import do_steps

logging.disable(logging.CRITICAL)
with make_client(raise_errors=False) as client:
    account(client, "host@example.com")                 # verified for a home (tick given directly), phone confirmed
    home = live_place(client)
    me = client.get("/api/auth/me").json()["id"]
    with SessionLocal() as db:                           # the tick covers the home only (the helper gives all four offers)
        db.get(Verification, me).offers = ["home"]
        db.commit()
    from tests.test_more_services import GUIDE
    guide = client.post("/api/provider/guides", json={**GUIDE, "city": "aleppo", "price": 60}).json()
    print("publish the new guide:", client.post(f"/api/provider/guides/{guide['id']}/publish").json().get("detail"))
    print("tick after that:", client.get("/api/verification").json()["status"], "| home still live:", client.get(f"/api/places/{home}").status_code == 200)
    do_steps(client)
    print("send:", client.post("/api/verification/send").json()["status"])
    admin(client)
    r = client.post(f"/api/admin/verifications/{me}/decide", json={"action": "reject", "reason": "The guide card is fake"})
    print("admin rejects the guide request ->", r.json()["status"])
    with SessionLocal() as db:
        ticked = is_verified(db, me)
    page = client.get(f"/api/places/{home}")
    print("the home:", page.status_code, "| tick on it:", page.json().get("host_tick") if page.status_code == 200 else None, "| host still has a tick:", ticked)
    sign_in(client, "host@example.com")
    print("host tries to send again:", client.post("/api/verification/send").json())
    sys.exit(0 if ticked else 1)
