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


def test_rates_for_several_currencies(client):
    from tests.helpers import account, admin

    assert client.get("/api/settings/rates").json() == {"syp": None, "eur": None, "try": None, "aed": None, "sar": None}
    account(client, "guest@example.com", role="guest")
    assert client.put("/api/admin/settings/rates/eur", json={"rate": 0.92}).status_code == 403
    admin(client)
    assert client.put("/api/admin/settings/rates/eur", json={"rate": 0.92}).json()["eur"] == 0.92
    client.put("/api/admin/settings/rates/try", json={"rate": 34.5})
    assert client.put("/api/admin/settings/rates/xyz", json={"rate": 1}).status_code == 422
    assert client.put("/api/admin/settings/rates/eur", json={"rate": -1}).status_code == 422
    # The pound set the old way shows here too, and the other way round.
    client.put("/api/admin/settings/rate", json={"rate": 15000})
    rates = client.get("/api/settings/rates").json()
    assert (rates["syp"], rates["eur"], rates["try"], rates["aed"]) == (15000, 0.92, 34.5, None)
    client.put("/api/admin/settings/rates/syp", json={"rate": 14500})
    assert client.get("/api/settings/rate").json()["rate"] == 14500
    assert client.put("/api/admin/settings/rates/eur", json={"rate": None}).json()["eur"] is None
