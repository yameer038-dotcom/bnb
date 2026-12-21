"""BE5-14: deleting a car (or driver, guide, event) leaves the guests' reports about it: the admin overview still counts
them, the list hides them, and closing one gives a 500 (BE1-08 fixed this for homes only)."""
from _be5_env import make_client

from app.db import SessionLocal  # noqa: E402
from app.features.reports import Report  # noqa: E402
from tests.helpers import account, admin, sign_in  # noqa: E402
from tests.test_services import live_car  # noqa: E402

with make_client() as client:
    account(client, "host@example.com")
    car_id = live_car(client)
    account(client, "guest@example.com", role="guest")
    assert client.post(f"/api/listings/{car_id}/report", json={"reason": "wrong_info", "text": "wrong photo"}).status_code == 201
    sign_in(client, "host@example.com")
    assert client.delete(f"/api/provider/cars/{car_id}").status_code == 204
    admin(client)
    counted = client.get("/api/admin/overview").json()["open_reports"]
    listed = client.get("/api/admin/reports").json()
    with SessionLocal() as db:
        report_id = db.query(Report).one().id if db.query(Report).count() else None
    closed = client.post(f"/api/admin/reports/{report_id}/close", json={"suspend": False}).status_code if report_id else None
    print("open_reports in the overview:", counted, "| rows in the report list:", len(listed), "| closing it:", closed)
    assert counted == 0, "the dashboard counts a report about a listing that no longer exists"
    print("PASS")
