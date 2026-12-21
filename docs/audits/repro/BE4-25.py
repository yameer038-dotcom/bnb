"""BE4-25: /api/handover cuts its list at 500 rows with no ORDER BY, and keeps phone numbers of stays that ended long ago.

handover.handover selects every accepted stay of the user (as guest or as host) with .limit(MAX_ROWS) and no ordering, so a host with
more than 500 accepted stays gets an arbitrary 500 of them (in practice the oldest by insertion): the guest arriving tomorrow may
have no phone button. The same query has no date window, so a guest's verified phone stays visible to the host for ever. The sibling
for cars, rides, tours and tickets (services/bookings.py handover) is being given an order and a 30 day window (BE5); stays are not.

The script lowers MAX_ROWS to 2 to show it with 3 stays. Exit 0 = the stay that starts soonest is listed, exit 1 = it is missing."""
import logging, sys
from _be4_env import make_client
from app.features import handover
from tests.helpers import account, book, live_place, sign_in

logging.disable(logging.CRITICAL)
with make_client() as client:
    account(client, "host@example.com")
    place = live_place(client)
    refs = []
    for n, start in enumerate((30, 20, 10)):                    # three guests; the last to book arrives first
        account(client, f"guest{n}@example.com", role="guest")
        ref = book(client, place, start_in_days=start).json()["reference"]
        sign_in(client, "host@example.com")
        client.post(f"/api/host/requests/{ref}/accept")
        refs.append(ref)
    handover.MAX_ROWS = 2                                       # the real limit is 500
    listed = [c["reference"] for c in client.get("/api/handover").json()]
    print("accepted stays:", len(refs), "| contacts returned:", len(listed), "| the stay that starts soonest (booked last) is listed:", refs[2] in listed)
    sys.exit(0 if refs[2] in listed else 1)
