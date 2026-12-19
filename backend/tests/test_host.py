from datetime import timedelta

from app.clock import syria_today
from app.db import SessionLocal
from app.models import Place
from tests.helpers import account, give_tick, sign_in, verify_phone

DRAFT = {
    "type": "chalet",
    "city": "latakia",
    "name": {"ar": "شاليه الغابة", "en": " Forest chalet "},
    "where": {"en": "Kassab"},
    "about": {"en": "Pine trees all around."},
    "max_guests": 4,
    "bedrooms": 2,
    "amenities": ["wifi", "parking"],
}


def account(client, email, role="host"):
    client.cookies.clear()
    body = {"email": email, "password": "long enough", "name": email.split("@")[0], "role": role, "accept_terms": True}
    assert client.post("/api/auth/signup", json=body).status_code == 201
    if role == "host":
        verify_phone(email)
        give_tick(email)


def create(client, **overrides):
    response = client.post("/api/host/places", json=DRAFT | overrides)
    assert response.status_code == 201, response.json()
    return response.json()


def stay(place_id):
    start = syria_today() + timedelta(days=7)
    return {"place_id": place_id, "check_in": str(start), "check_out": str(start + timedelta(days=2)), "guests": 2}


def public_ids(client):
    return [p["id"] for p in client.get("/api/places").json()]


def test_only_hosts_can_use_host_pages(client):
    assert client.get("/api/host/places").json()["detail"] == "sign_in"
    account(client, "guest@example.com", role="guest")
    assert client.get("/api/host/places").status_code == 403


def test_new_listing_starts_as_a_hidden_draft(client):
    account(client, "host@example.com")
    place = create(client, price=None)
    assert place["id"].startswith("p-") and place["status"] == "draft"
    assert place["name"] == {"ar": "شاليه الغابة", "en": "Forest chalet"}
    assert [p["id"] for p in client.get("/api/host/places").json()] == [place["id"]]

    assert place["id"] not in public_ids(client)
    assert client.get(f"/api/places/{place['id']}").status_code == 404
    assert client.post("/api/quotes", json=stay(place["id"])).status_code == 404


def test_publish_needs_price_name_type_and_city(client):
    account(client, "host@example.com")
    place = create(client, price=None)
    response = client.post(f"/api/host/places/{place['id']}/publish")
    assert (response.status_code, response.json()["detail"]) == (400, "incomplete")

    client.patch(f"/api/host/places/{place['id']}", json={"price": 70})
    assert client.post(f"/api/host/places/{place['id']}/publish").json()["status"] == "live"
    assert place["id"] in public_ids(client)
    assert client.post("/api/quotes", json=stay(place["id"])).json()["total"] == 140

    no_name = create(client, price=50, name={"en": "  "})
    assert client.post(f"/api/host/places/{no_name['id']}/publish").status_code == 400


def test_live_listing_cannot_be_emptied(client):
    account(client, "host@example.com")
    place = create(client, price=60)
    client.post(f"/api/host/places/{place['id']}/publish")
    response = client.patch(f"/api/host/places/{place['id']}", json={"price": None})
    assert (response.status_code, response.json()["detail"]) == (400, "incomplete")


def test_hosts_change_only_their_own_places(client):
    account(client, "one@example.com")
    mine = create(client, price=60)
    account(client, "two@example.com")
    url = f"/api/host/places/{mine['id']}"
    assert client.get(url).json()["detail"] == "not_yours"
    assert client.patch(url, json={"price": 1}).status_code == 403
    assert client.post(f"{url}/publish").status_code == 403
    assert client.delete(url).status_code == 403
    assert client.patch("/api/host/places/courtyard-house", json={"price": 1}).status_code == 403
    assert client.get("/api/host/places").json() == []


def test_bad_values_are_rejected(client):
    account(client, "host@example.com")
    for bad in ({"type": "castle"}, {"city": "paris"}, {"price": 0}, {"amenities": ["helipad"]},
                {"name": {"es": "Casa"}}, {"name": {"en": "x" * 81}}, {"max_guests": 0}):
        assert client.post("/api/host/places", json=DRAFT | bad).status_code == 422, bad


def test_delete(client):
    account(client, "host@example.com")
    unused = create(client, price=60)
    assert client.delete(f"/api/host/places/{unused['id']}").status_code == 204
    assert client.get("/api/host/places").json() == []

    booked = create(client, price=60)
    client.post(f"/api/host/places/{booked['id']}/publish")
    account(client, "guest@example.com", role="guest")
    client.post("/api/bookings", json=stay(booked["id"]) | {"pay_method": "card"})
    sign_in(client, "host@example.com")
    response = client.delete(f"/api/host/places/{booked['id']}")
    assert (response.status_code, response.json()["detail"]) == (409, "has_bookings")


def test_examples_are_live_with_amenities(client):
    place = client.get("/api/places/courtyard-house").json()
    assert place["status"] == "live" and place["amenities"] == ["solar", "wifi", "hot_water", "ac"]
    assert "owner_id" not in place
    with SessionLocal() as db:
        assert db.get(Place, "courtyard-house").owner_id is None
