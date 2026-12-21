"""BE5-10: POST /api/events/quote with the last possible date gives a 500 (the weekly-dates loop steps past date.max).
No sign-in needed. Same family as BE2-02, whose fix covered the list only."""
from _be5_env import make_client

with make_client() as client:
    body = {"event_id": "event-ex-001", "date": "9999-12-31", "tickets": {"standard": 1}}
    quote = client.post("/api/events/quote", json=body)
    order = client.post("/api/events/bookings", json={**body, "pay_method": "card"})
    print("quote:", quote.status_code, "| booking:", order.status_code)
    assert quote.status_code < 500 and order.status_code < 500
    print("PASS")
