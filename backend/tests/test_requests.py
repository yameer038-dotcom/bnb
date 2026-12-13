from tests.helpers import account, book, live_place, sign_in


def setup(client):
    """A host with one live place, and a guest who requested it."""
    account(client, "host@example.com")
    place_id = live_place(client)
    account(client, "guest@example.com", role="guest")
    reference = book(client, place_id).json()["reference"]
    return place_id, reference


def test_host_sees_requests_for_their_places_only(client):
    place_id, reference = setup(client)
    account(client, "other@example.com")
    assert client.get("/api/host/requests").json() == []

    sign_in(client, "host@example.com")
    [request] = client.get("/api/host/requests").json()
    assert request["reference"] == reference and request["place_id"] == place_id
    assert request["status"] == "pending" and request["guest_name"] == "guest"
    assert request["place_name"] == {"en": "Test farm"} and request["total"] == 100
    assert "transaction_number" not in request


def test_accept_and_decline(client):
    place_id, first = setup(client)
    second = book(client, place_id, start_in_days=20).json()["reference"]

    sign_in(client, "host@example.com")
    assert client.post(f"/api/host/requests/{first}/accept").json()["status"] == "accepted"
    assert client.post(f"/api/host/requests/{second}/decline").json()["status"] == "declined"

    again = client.post(f"/api/host/requests/{first}/decline")
    assert (again.status_code, again.json()["detail"]) == (409, "not_pending")


def test_only_the_owner_decides(client):
    _, reference = setup(client)
    assert client.post(f"/api/host/requests/{reference}/accept").status_code == 403  # the guest
    account(client, "other@example.com")
    response = client.post(f"/api/host/requests/{reference}/accept")
    assert (response.status_code, response.json()["detail"]) == (403, "not_yours")
    assert client.post("/api/host/requests/DEMO-NOPE/accept").status_code == 404


def test_guest_sees_their_trips(client):
    _, reference = setup(client)
    [trip] = client.get("/api/trips").json()
    assert (trip["reference"], trip["status"], trip["place_name"]) == (reference, "pending", {"en": "Test farm"})

    sign_in(client, "host@example.com")
    client.post(f"/api/host/requests/{reference}/accept")
    assert client.get("/api/trips").json() == []

    sign_in(client, "guest@example.com")
    assert client.get("/api/trips").json()[0]["status"] == "accepted"

    client.cookies.clear()
    assert client.get("/api/trips").status_code == 401
