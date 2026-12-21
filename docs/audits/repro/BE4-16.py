"""BE4-16: a host can swap the confirmed phone number while the tick request is waiting, and the tick is still approved.

The tick promises "WhatsApp number confirmed by code". trust.set_phone calls verification.recheck, but recheck only reacts
to a host who is already "verified" (or keeps a tick). A host whose request is "waiting" (sent, not decided) keeps status
"waiting", their new number is unconfirmed, and decide(approve) never looks at phone_verified. The public tick then still lists
"whatsapp" among the checks.

Exit 0 = the request goes back to "needs_fix" (or approval is refused), exit 1 = approved with an unconfirmed phone."""
import logging, sys
from _be4_env import make_client
from tests.helpers import account, admin, sign_in, verify_phone, live_place
from tests.test_verification import do_steps

logging.disable(logging.CRITICAL)
CHECKS = ["name_matches", "face_matches", "proof_matches", "call_done"]
with make_client() as client:
    account(client, "host@example.com", verified=False)
    verify_phone("host@example.com")
    place = client.post("/api/host/places", json={"type": "farm", "city": "hama", "price": 40, "name": {"en": "Farm"}, "max_guests": 4}).json()["id"]
    do_steps(client)
    assert client.post("/api/verification/send").json()["status"] == "waiting"
    me = client.get("/api/auth/me").json()["id"]

    changed = client.put("/api/account/phone", json={"phone": "+963 944 000 111"}).json()      # someone else's number, never confirmed
    print("after the swap: phone_verified =", changed["phone_verified"], "| tick request =", client.get("/api/verification").json()["status"])

    admin(client)
    result = client.post(f"/api/admin/verifications/{me}/decide", json={"action": "approve", "checked": CHECKS})
    print("admin approves ->", result.status_code, result.json().get("status") or result.json())
    detail = client.get(f"/api/admin/verifications/{me}").json()
    print("the host's phone is confirmed:", detail["phone_verified"])
    sign_in(client, "host@example.com")
    client.post(f"/api/host/places/{place}/publish")  # needs phone_verified too, so the host cannot publish... but the tick is public:
    from app.db import SessionLocal
    from app.features.verification import public_tick
    with SessionLocal() as db:
        tick = public_tick(db, me)
    print("public tick says:", tick and tick["checks"])
    sys.exit(0 if not (tick and "whatsapp" in tick["checks"] and not detail["phone_verified"]) else 1)
