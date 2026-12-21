"""BE4-20: two requests at the same moment that both pass a "does it exist yet?" check give one a clean answer and the other an
error 500 (the database's unique rule catches it, so nothing is saved twice, but the person sees a crash).

Places: reviews.write_review (one review per booking: double click on "Send") and messages.start (one conversation per guest and
place: opening the chat twice). The script holds both requests just before they save, which is only a way to make the double click
deterministic (both have then already seen "nothing there yet").

Exit 0 = both requests get a clean answer, exit 1 = a 500."""
import logging, sys, threading
from sqlalchemy.orm import Session
from _be4_env import make_client
from tests.helpers import account, book, live_place, sign_in
from tests.test_reviews import move_to_past
from app.features.messages import Conversation
from app.features.reviews import Review

logging.disable(logging.CRITICAL)
bad = []
_original_add = Session.add


def twice(make_request, kind):
    """Run make_request in two threads; both wait right before db.add(<kind>) until both have arrived."""
    barrier = threading.Barrier(2, timeout=10)

    def add(self, obj, *a, **k):
        if isinstance(obj, kind):
            try:
                barrier.wait()
            except threading.BrokenBarrierError:
                pass
        return _original_add(self, obj, *a, **k)

    Session.add = add
    try:
        results = []
        threads = [threading.Thread(target=lambda: results.append(make_request())) for _ in range(2)]
        [t.start() for t in threads]; [t.join() for t in threads]
    finally:
        Session.add = _original_add
    return sorted(r.status_code for r in results)


with make_client(raise_errors=False) as client:
    account(client, "host@example.com")
    place = live_place(client)
    account(client, "guest@example.com", role="guest")
    ref = book(client, place).json()["reference"]
    sign_in(client, "host@example.com")
    client.post(f"/api/host/requests/{ref}/accept")
    move_to_past(ref)
    sign_in(client, "guest@example.com")

    codes = twice(lambda: client.post("/api/reviews", json={"reference": ref, "stars": 5, "text": "Lovely stay, quiet and clean."}), Review)
    print("review sent twice at once         ->", codes, "(expected [201, 409])")
    if 500 in codes:
        bad.append("review")

    codes = twice(lambda: client.post("/api/conversations", json={"place_id": place}), Conversation)
    print("conversation opened twice at once ->", codes, "(expected [200, 200])")
    if 500 in codes:
        bad.append("conversation")

sys.exit(1 if bad else 0)
