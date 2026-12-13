from tests.helpers import account, admin


def test_rate_is_public_and_set_by_admins(client):
    assert client.get("/api/settings/rate").json() == {"rate": None}
    account(client, "guest@example.com", role="guest")
    assert client.put("/api/admin/settings/rate", json={"rate": 15000}).status_code == 403

    admin(client)
    assert client.put("/api/admin/settings/rate", json={"rate": 15000}).json() == {"rate": 15000}
    assert client.put("/api/admin/settings/rate", json={"rate": 14500.5}).json() == {"rate": 14500.5}
    assert client.put("/api/admin/settings/rate", json={"rate": -1}).status_code == 422
    client.cookies.clear()
    assert client.get("/api/settings/rate").json() == {"rate": 14500.5}

    admin(client, "admin2@example.com")
    assert client.put("/api/admin/settings/rate", json={"rate": None}).json() == {"rate": None}
    assert client.get("/api/settings/rate").json() == {"rate": None}
