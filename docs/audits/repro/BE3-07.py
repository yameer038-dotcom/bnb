"""BE3 host.update_place: "a new address is checked again" compares the whole `where` text (all four languages),
so adding a French spelling of the area, fixing a typo in the Arabic, or even the front end sending the same text with
different spacing order is "an address change": the host's verified tick is taken away from ALL their listings.
Run: python docs/audits/repro/BE3-07.py   (fails today; passes when only a real change of city or area counts)."""
import _be3_env as env

client = env.make_client()
from helpers import account  # noqa: E402

account(client, "host@example.com")  # verified host (phone and tick)
body = {"type": "chalet", "city": "latakia", "name": {"en": "Forest chalet"}, "price": 60, "where": {"en": "Kassab, Latakia"}}
place = client.post("/api/host/places", json=body).json()
assert client.post(f"/api/host/places/{place['id']}/publish").status_code == 200
before = client.get(f"/api/places/{place['id']}").json()["host_tick"]
print("tick before:", bool(before))

# The host only adds the French name of the same area (the screen sends every language of the text)
client.patch(f"/api/host/places/{place['id']}", json={"where": {"en": "Kassab, Latakia", "fr": "Kassab, Lattaquie"}})
after = client.get(f"/api/places/{place['id']}").json()["host_tick"]
print("tick after adding a French spelling of the same area:", bool(after))
assert before and after, "BUG: translating the area text removed the verified tick"
