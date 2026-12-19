from datetime import timedelta

from app.clock import syria_today
from tests.helpers import account, book, live_place, sign_in


def quote(client, place_id, start_in_days, nights):
    start = syria_today() + timedelta(days=start_in_days)
    body = {"place_id": place_id, "check_in": str(start), "check_out": str(start + timedelta(days=nights)), "guests": 2}
    return client.post("/api/quotes", json=body)


def setup_accepted(client):
    """A place with an accepted stay from day 10 to day 13."""
    account(client, "host@example.com")
    place_id = live_place(client)
    account(client, "guest@example.com", role="guest")
    reference = book(client, place_id, start_in_days=10, nights=3).json()["reference"]
    sign_in(client, "host@example.com")
    assert client.post(f"/api/host/requests/{reference}/accept").status_code == 200
    return place_id


def test_overlapping_stays_are_refused(client):
    place_id = setup_accepted(client)
    for start, nights in ((10, 3), (9, 2), (12, 5), (11, 1), (8, 10)):
        response = book(client, place_id, start_in_days=start, nights=nights)
        assert (response.status_code, response.json()["detail"]) == (409, "dates_taken"), (start, nights)
        assert quote(client, place_id, start, nights).json()["detail"] == "dates_taken"


def test_touching_stays_are_fine(client):
    place_id = setup_accepted(client)
    sign_in(client, "guest@example.com")
    assert book(client, place_id, start_in_days=13, nights=2).status_code == 201  # arrives the day they leave
    assert book(client, place_id, start_in_days=8, nights=2).status_code == 201  # leaves the day they arrive


def test_pending_and_declined_requests_do_not_block(client):
    account(client, "host@example.com")
    place_id = live_place(client)
    account(client, "guest@example.com", role="guest")
    first = book(client, place_id, start_in_days=10, nights=3).json()["reference"]
    account(client, "guest2@example.com", role="guest")
    assert book(client, place_id, start_in_days=10, nights=3).status_code == 201
    sign_in(client, "host@example.com")
    client.post(f"/api/host/requests/{first}/decline")
    sign_in(client, "guest@example.com")
    assert book(client, place_id, start_in_days=11, nights=1).status_code == 201


def test_other_places_are_not_blocked(client):
    setup_accepted(client)
    assert book(client, "courtyard-house", start_in_days=10, nights=3).status_code == 201


def test_cannot_accept_two_overlapping_requests(client):
    account(client, "host@example.com")
    place_id = live_place(client)
    account(client, "guest@example.com", role="guest")
    first = book(client, place_id, start_in_days=10, nights=3).json()["reference"]
    second = book(client, place_id, start_in_days=12, nights=3).json()["reference"]
    sign_in(client, "host@example.com")
    assert client.post(f"/api/host/requests/{first}/accept").status_code == 200
    response = client.post(f"/api/host/requests/{second}/accept")
    assert (response.status_code, response.json()["detail"]) == (409, "dates_taken")
    assert client.post(f"/api/host/requests/{second}/decline").status_code == 200
