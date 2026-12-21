"""BE4-22: GET /api/host/places/{id}/calendar?month=9999-12 is an error 500 (OverflowError), not a 400.

calendar._month accepts any year 1-9999; calendar() then does first + timedelta(days=32), which is past the last date Python
can hold in December 9999.

Exit 0 = a clean 400 bad_month (or a calendar), exit 1 = error 500."""
import logging, sys
from _be4_env import make_client
from tests.helpers import account, live_place

logging.disable(logging.CRITICAL)
with make_client(raise_errors=False) as client:
    account(client, "host@example.com")
    place = live_place(client)
    r = client.get(f"/api/host/places/{place}/calendar", params={"month": "9999-12"})
    print("month=9999-12 ->", r.status_code, r.text[:60])
    sys.exit(0 if r.status_code in (200, 400) else 1)
