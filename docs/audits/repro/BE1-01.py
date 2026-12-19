"""An admin who suspends and restores a DRAFT home turns it live, skipping the tick and phone checks."""
import _be1_env as env

with env.make_client() as client:
    from helpers import account, admin
    account(client, "host@example.com", role="host", verified=False)   # no verified phone, no tick
    place = client.post("/api/host/places", json={"type": "farm", "city": "hama", "name": {"en": "Draft farm"}, "price": 50}).json()
    print("publish by unverified host:", client.post(f"/api/host/places/{place['id']}/publish").status_code, "(400 expected)")
    admin(client)
    client.post(f"/api/admin/places/{place['id']}/suspend")
    r = client.post(f"/api/admin/places/{place['id']}/restore").json()
    print("status after restore:", r["status"])
    client.cookies.clear()
    shown = client.get(f"/api/places/{place['id']}").status_code
    print("guests can open it:", shown)
    assert r["status"] != "live", "BUG: restore made an unverified draft live"
