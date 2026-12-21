"""BE4-23: "Restore" in the admin screen turns a suspended example listing (no owner) into a draft nobody can publish.

admin.set_suspended / set_listing_suspended send a restored listing back to "draft" unless its owner exists, has a verified phone
and the tick (homes), or always (service listings). The example homes, cars, drivers, guides and events of a development or
demo server have no owner, so after Suspend then Restore they are gone from the site and no host can publish them again.

Exit 0 = the restored example is live again, exit 1 = it became a draft."""
import logging, sys
from _be4_env import make_client
from tests.helpers import admin

logging.disable(logging.CRITICAL)
with make_client() as client:
    admin(client)
    home = next(p for p in client.get("/api/admin/places").json() if p["owner_email"] is None)
    client.post(f"/api/admin/places/{home['id']}/suspend")
    after_home = client.post(f"/api/admin/places/{home['id']}/restore").json()["status"]
    car = next(x for x in client.get("/api/admin/listings").json() if x["owner_email"] is None)
    client.post(f"/api/admin/listings/{car['id']}/suspend")
    after_car = client.post(f"/api/admin/listings/{car['id']}/restore").json()["status"]
    print(f"example home {home['id']}: was {home['status']}, after suspend + restore: {after_home}")
    print(f"example listing {car['id']}: was {car['status']}, after suspend + restore: {after_car}")
    sys.exit(0 if after_home == "live" and after_car == "live" else 1)
