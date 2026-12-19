"""FE1-04: ProviderServices.jsx keeps stale city_prices when the driver's base city changes; the entry for the
new base city is hidden in the form (it lists only the OTHER cities) but is still sent, and the server accepts it,
so the public driver page lists "Aleppo <-> Aleppo $30".
Run: python docs/audits/repro/FE1-04.py   (exit 1 = bug present)
"""
import sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).parent))
from _fe1_env import ROOT, make_client

client = make_client()
with client:
    from tests.helpers import account
    account(client, "driver@example.com")
    body = {"vehicle": "sedan", "make_model": "Kia Rio", "seats": 4, "languages": ["ar"], "city": "damascus",
            "title": {"en": "Sam"}, "area": {"en": "Mezzeh"}, "about": {},
            "airport_prices": {}, "city_prices": {"aleppo": 30}, "in_city_price": None}
    made = client.post("/api/provider/transport", json=body)
    assert made.status_code == 201, made.text
    did = made.json()["id"]
    # The host changes the base city to Aleppo in the form. Rows shown: every city except Aleppo; the
    # table still holds {"aleppo": "30"} and ProviderServices.jsx toBody.rides sends prices(f.city_prices) unchanged.
    edit = client.patch(f"/api/provider/transport/{did}", json={**body, "city": "aleppo"})
    print("edit status:", edit.status_code)
    saved = edit.json()
    print("city:", saved["city"], "city_prices:", saved["city_prices"])
    client.post(f"/api/provider/transport/{did}/publish")
    public = client.get(f"/api/transport/{did}").json()
    print("public page routes:", public["city"], "<->", list(public["city_prices"]))
    if public["city"] in public["city_prices"]:
        print("BUG PRESENT: a route from", public["city"], "to itself is listed")
        sys.exit(1)
print("ok")
