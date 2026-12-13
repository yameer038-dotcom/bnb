from tests.helpers import account, admin


def test_signed_in_users_report_a_listing(client):
    body = {"reason": "fake", "text": "Photos are from another site"}
    assert client.post("/api/places/courtyard-house/report", json=body).status_code == 401
    account(client, "guest@example.com", role="guest")
    assert client.post("/api/places/courtyard-house/report", json=body).status_code == 201
    assert client.post("/api/places/courtyard-house/report", json={"reason": "spam"}).status_code == 422
    assert client.post("/api/places/nowhere/report", json=body).status_code == 404
    assert client.get("/api/admin/reports").status_code == 403

    admin(client)
    [report] = client.get("/api/admin/reports").json()
    assert (report["place_id"], report["reason"], report["text"]) == ("courtyard-house", "fake", "Photos are from another site")
    assert report["reporter_email"] == "guest@example.com"
    assert client.get("/api/admin/overview").json()["open_reports"] == 1


def test_close_report_optionally_suspends(client):
    account(client, "guest@example.com", role="guest")
    first = client.post("/api/places/courtyard-house/report", json={"reason": "other"}).json()["id"]
    second = client.post("/api/places/stone-house/report", json={"reason": "unsafe"}).json()["id"]

    admin(client)
    closed = client.post(f"/api/admin/reports/{first}/close", json={}).json()
    assert (closed["status"], closed["place_status"]) == ("closed", "live")
    closed = client.post(f"/api/admin/reports/{second}/close", json={"suspend": True}).json()
    assert (closed["status"], closed["place_status"]) == ("closed", "suspended")
    assert client.get("/api/places/stone-house").status_code == 404

    assert client.get("/api/admin/reports").json() == []
    assert len(client.get("/api/admin/reports", params={"status": "closed"}).json()) == 2
    assert client.post(f"/api/admin/reports/{first}/close", json={}).status_code == 409
    assert client.post("/api/admin/reports/999/close", json={}).status_code == 404
