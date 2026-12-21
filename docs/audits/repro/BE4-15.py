"""BE4-15: one account can bury every other report: reports have no limit per person and the admin list shows only the newest 500.

POST /api/places/{id}/report (and /api/listings/{id}/report) accept any number of reports from the same user about the same
listing. GET /api/admin/reports orders by newest first and cuts at 500 (MAX_ROWS), so after 500 newer reports the oldest open report
(a real "unsafe" report) cannot be seen or closed from the screen, while the overview still counts it.

Exit 0 = the genuine report is still listed, exit 1 = it is hidden."""
import logging, sys
from _be4_env import make_client
from tests.helpers import account, admin

logging.disable(logging.CRITICAL)
with make_client() as client:
    account(client, "real@example.com", role="guest")
    first = client.post("/api/places/courtyard-house/report", json={"reason": "unsafe", "text": "The balcony is falling off"}).json()["id"]
    account(client, "troll@example.com", role="guest")
    statuses = {client.post("/api/places/stone-house/report", json={"reason": "other", "text": "x"}).status_code for _ in range(505)}
    admin(client)
    listed = client.get("/api/admin/reports").json()
    counted = client.get("/api/admin/overview").json()["open_reports"]
    print("report requests answered with:", statuses, "| open reports counted:", counted, "| shown in the list:", len(listed),
          "| the genuine 'unsafe' report is listed:", first in [r["id"] for r in listed])
    sys.exit(0 if first in [r["id"] for r in listed] else 1)
