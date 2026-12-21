"""BE3 host.update_place: the "address changed, check again" rule runs only while the home is LIVE. Since E2E-06 a host
can take a home offline (unpublish -> draft), change its city and area freely (a draft is not rechecked), and publish it
again: the verified tick, given for the old address, now shows on a home somewhere else.
Run: python docs/audits/repro/BE3-06.py   (fails today; passes when publishing a changed address needs a new check)."""
import _be3_env as env

client = env.make_client()
from helpers import account  # noqa: E402

account(client, "host@example.com")  # verified host (phone and tick) for a home in Latakia
body = {"type": "chalet", "city": "latakia", "name": {"en": "Forest chalet"}, "price": 60, "where": {"en": "Kassab, Latakia"}}
place = client.post("/api/host/places", json=body).json()
url = f"/api/host/places/{place['id']}"
assert client.post(url + "/publish").status_code == 200
print("1. live in", client.get(url).json()["city"], "- tick shown:", bool(client.get(f"/api/places/{place['id']}").json()["host_tick"]))

assert client.post(url + "/unpublish").status_code == 200
moved = client.patch(url, json={"city": "damascus", "where": {"en": "Mezzeh, Damascus"}})
print("2. hidden, then moved to", moved.json()["city"], moved.json()["where"], "->", moved.status_code)
published = client.post(url + "/publish")
shown = client.get(f"/api/places/{place['id']}").json()
print("3. published again:", published.status_code, "in", shown["city"], "- tick shown:", bool(shown["host_tick"]))
assert not (published.status_code == 200 and shown["host_tick"]), "BUG: a tick checked for Latakia now shows on a home in Damascus"
