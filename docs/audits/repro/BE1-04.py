"""created_at of a request goes out with no time zone; a browser reads it as local time (3 hours off in Syria)."""
import _be1_env as env

with env.make_client() as client:
    from helpers import account, book, live_place, sign_in
    account(client, "host@example.com")
    pid = live_place(client)
    account(client, "guest@example.com", role="guest")
    assert book(client, pid).status_code == 201
    stamp = client.get("/api/trips").json()[0]["created_at"]
    print("created_at:", stamp)
    assert stamp.endswith(("Z", "+00:00")), "BUG: created_at has no zone, so new Date(stamp) is read as local time"
