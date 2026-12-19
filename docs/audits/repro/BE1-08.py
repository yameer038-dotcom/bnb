"""Deleting a place leaves its reports behind: admins cannot see them, but the open-reports count keeps them."""
import _be1_env as env

with env.make_client() as client:
    from helpers import account, admin, live_place
    account(client, "host@example.com")
    pid = live_place(client)
    account(client, "guest@example.com", role="guest")
    assert client.post(f"/api/places/{pid}/report", json={"reason": "fake", "text": "x"}).status_code == 201
    from helpers import sign_in
    sign_in(client, "host@example.com")
    assert client.delete(f"/api/host/places/{pid}").status_code == 204
    admin(client)
    listed = client.get("/api/admin/reports").json()
    counted = client.get("/api/admin/overview").json()["open_reports"]
    print("reports admin can see:", len(listed), " open_reports counted:", counted)
    assert counted == len(listed), "BUG: the dashboard counts a report nobody can open or close"
