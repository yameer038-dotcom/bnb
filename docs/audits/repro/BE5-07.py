"""BE5-07: service requests send created_at without a time zone (stays send it with one; BE1-04 fixed stays only)."""
from _be5_env import make_client

from tests.helpers import account, book, live_place  # noqa: E402
from tests.test_services import live_car, rent  # noqa: E402

with make_client() as client:
    account(client, "host@example.com")
    place_id, car_id = live_place(client), live_car(client)
    account(client, "guest@example.com", role="guest")
    book(client, place_id, start_in_days=10)
    rent(client, car_id, start=20, days=2)
    stay = client.get("/api/trips").json()[0]["created_at"]
    service = client.get("/api/services/trips").json()[0]["created_at"]
    print("stay    created_at:", stay)
    print("service created_at:", service)
    zoned = lambda text: text.endswith("Z") or text[-6:-5] in "+-"
    assert zoned(stay), "setup: stays carry a zone"
    assert zoned(service), "a browser reads a service request's time as its own local time (3 hours wrong in Syria)"
    print("PASS")
