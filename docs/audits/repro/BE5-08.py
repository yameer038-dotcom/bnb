"""BE5-08: a host's accept can overwrite a guest's cancel that happened a moment earlier (the status is read before the
lock and never re-read). To make the moment long enough, the script holds the app's own accept_lock while the host's
request waits for it: that is exactly what two real requests at the same time would do."""
from _be5_env import make_client

import threading, time  # noqa: E402

from fastapi.testclient import TestClient  # noqa: E402

from app.availability import accept_lock  # noqa: E402
from app.main import app  # noqa: E402
from tests.helpers import account, sign_in  # noqa: E402
from tests.test_services import live_car, rent  # noqa: E402

with make_client() as client:
    account(client, "host@example.com")
    car_id = live_car(client)
    account(client, "guest@example.com", role="guest")
    reference = rent(client, car_id, start=20, days=2).json()["reference"]
    sign_in(client, "host@example.com"); host_jar = dict(client.cookies)
    sign_in(client, "guest@example.com"); guest_jar = dict(client.cookies)

    answers = {}

    def host_accepts():
        answers["accept"] = TestClient(app, cookies=host_jar).post(f"/api/services/requests/{reference}/accept").status_code

    guest = TestClient(app, cookies=guest_jar)
    with accept_lock:                       # the host's request has read the booking (pending) and waits here
        thread = threading.Thread(target=host_accepts)
        thread.start()
        time.sleep(1.0)
        cancel = guest.post(f"/api/services/trips/{reference}/cancel")
        print("guest cancels:", cancel.status_code, cancel.json()["status"])
    thread.join()
    final = [t["status"] for t in guest.get("/api/services/trips").json() if t["reference"] == reference][0]
    print("host's accept answered", answers["accept"], "| final status:", final)
    assert final == "cancelled", "the guest was told 'cancelled' but the booking is back to 'accepted' and holds the dates"
    print("PASS")
