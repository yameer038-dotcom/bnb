"""BE2-08: removing a tick returns 'the guests to tell' but leaves out everyone who booked a car, ride or guide."""
from _env import make_client, ROOT  # noqa
from datetime import date, timedelta
from tests.helpers import account, admin
from tests.test_more_services import listing, host_id, GUIDE

with make_client() as client:
    account(client, "guide@example.com")
    gid = listing("guides", GUIDE, city="damascus", price=80, owner=host_id(client))
    day = str(date.today() + timedelta(days=10))
    account(client, "tourist@example.com", role="guest")
    ref = client.post("/api/guides/bookings", json={"guide_id": gid, "date": day, "length": "full", "people": 2, "pay_method": "card"}).json()["reference"]
    client.cookies.clear(); client.post("/api/auth/login", json={"email": "guide@example.com", "password": "long enough"})
    assert client.post(f"/api/services/requests/{ref}/accept").status_code == 200
    from app.db import SessionLocal
    from app.models import User
    with SessionLocal() as db:
        uid = db.query(User).filter(User.email == "guide@example.com").one().id
    admin(client, "admin@example.com")
    out = client.post(f"/api/admin/verifications/{uid}/remove", json={"reason": "fake licence"})
    print(out.status_code, out.json())
    assert out.json()["guests"], f"accepted tour {ref} for {day} is not in the list of guests to tell"
    print("PASS")
