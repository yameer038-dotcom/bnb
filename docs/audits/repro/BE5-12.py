"""BE5-12: GET /api/events?limit=-1 drops the last event (BE2-11 closed this for cars, transport and guides only)."""
from _be5_env import make_client

with make_client() as client:
    everything = client.get("/api/events").json()
    negative = client.get("/api/events", params={"limit": -1})
    print("all events:", len(everything), "| limit=-1:", negative.status_code, len(negative.json()) if negative.status_code == 200 else negative.json())
    assert negative.status_code == 422, "a negative limit must be refused like on the other lists"
    print("PASS")
