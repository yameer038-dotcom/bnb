"""BE4-19: a guest with an accepted booking cannot open a chat with the host once the host has hidden the home.

messages.start refuses unless place.status == "live" (404 place_not_found), but a hidden home (renovation, a break: E2E-06) keeps
its accepted bookings valid, and "ask the host" matters most then. Opening an existing chat still works, so only guests who had
not yet opened the chat are locked out.

Exit 0 = the guest can open the chat (200), exit 1 = 404."""
import logging, sys
from _be4_env import make_client
from tests.helpers import account, book, live_place, sign_in

logging.disable(logging.CRITICAL)
with make_client() as client:
    account(client, "host@example.com")
    place = live_place(client)
    account(client, "guest@example.com", role="guest")
    ref = book(client, place).json()["reference"]
    sign_in(client, "host@example.com")
    assert client.post(f"/api/host/requests/{ref}/accept").status_code == 200
    assert client.post(f"/api/host/places/{place}/unpublish").status_code == 200   # "Hide from guests"
    sign_in(client, "guest@example.com")
    r = client.post("/api/conversations", json={"place_id": place})
    print("guest with an accepted booking opens the chat:", r.status_code, r.json())
    sys.exit(0 if r.status_code == 200 else 1)
