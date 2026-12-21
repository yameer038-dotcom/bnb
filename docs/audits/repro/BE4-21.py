"""BE4-21: a number too big for the database in the address of an endpoint is an error 500, not a 404.

conversation_id, review_id, season_id, report_id and user_id are plain `int` path parameters. SQLite cannot hold an integer above
2**63-1, so db.get(Model, 99999999999999999999999) raises OverflowError inside the driver (the same family as BE1-02, which was
fixed for search parameters only).

Exit 0 = every address answers 404 (or 422), exit 1 = at least one 500."""
import logging, sys
from _be4_env import make_client
from tests.helpers import account, admin, live_place

logging.disable(logging.CRITICAL)
BIG = "9" * 25
bad = []
with make_client(raise_errors=False) as client:
    account(client, "host@example.com")
    place = live_place(client)
    for method, path, body in [
        ("GET", f"/api/conversations/{BIG}", None),
        ("POST", f"/api/conversations/{BIG}/messages", {"text": "hi"}),
        ("POST", f"/api/reviews/{BIG}/reply", {"text": "thanks"}),
        ("DELETE", f"/api/host/places/{place}/seasons/{BIG}", None),
    ]:
        status = client.request(method, path, json=body).status_code
        print(f"{method:6} {path[:62]:62} -> {status}")
        if status >= 500:
            bad.append(path)
    admin(client)
    for method, path, body in [
        ("POST", f"/api/admin/reports/{BIG}/close", {}),
        ("GET", f"/api/admin/verifications/{BIG}", None),
        ("GET", f"/api/admin/verifications/{BIG}/files/selfie", None),
        ("POST", f"/api/admin/verifications/{BIG}/decide", {"action": "fix", "reason": "x"}),
        ("POST", f"/api/admin/verifications/{BIG}/remove", {"reason": "because"}),
        ("POST", f"/api/admin/verifications/{BIG}/reopen", None),
    ]:
        status = client.request(method, path, json=body).status_code
        print(f"{method:6} {path[:62]:62} -> {status}")
        if status >= 500:
            bad.append(path)
sys.exit(1 if bad else 0)
