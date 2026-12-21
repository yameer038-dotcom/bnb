"""BE3 host name: the place page shows "Hosted by <first name>", and the server takes the first word of the account
name. For Syrian names that start with Um / Abu / Abd (and Arabic equivalents) the first word is not a name: the
guest reads "Hosted by Abu". The same mistake was fixed for greetings in frontend/src/names.js, not here.
Run: python docs/audits/repro/BE3-08.py   (fails today; passes when the kunya keeps its second word)."""
import _be3_env as env

client = env.make_client()
from helpers import give_tick, verify_phone  # noqa: E402

wrong = []
for index, name in enumerate(["Abu Samer", "Um Khaled", "أم خالد", "عبد الله حداد", "Hiba (host)"]):
    email = f"h{index}@example.com"
    client.cookies.clear()
    client.post("/api/auth/signup", json={"email": email, "password": "long enough", "name": name, "role": "host", "accept_terms": True})
    verify_phone(email)
    give_tick(email)
    place = client.post("/api/host/places", json={"type": "farm", "city": "hama", "name": {"en": "Farm"}, "price": 50}).json()
    assert client.post(f"/api/host/places/{place['id']}/publish").status_code == 200
    shown = client.get(f"/api/places/{place['id']}").json()["host_first_name"]
    print(f"account name {name!r:18} -> 'Hosted by {shown}'")
    if name.split()[0] == shown and name.split()[0].lower() in ("abu", "um", "أم", "عبد"):
        wrong.append(name)
assert not wrong, f"BUG: the host's kunya is cut to its first word for {wrong}"
