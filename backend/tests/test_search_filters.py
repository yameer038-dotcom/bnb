import pytest

from tests.helpers import account


def ids(places):
    return {p["id"] for p in places}


def test_guests_keeps_places_big_enough(client):
    everything = client.get("/api/places").json()
    big = client.get("/api/places", params={"guests": "8"}).json()
    assert big and len(big) < len(everything)
    assert all(p["max_guests"] >= 8 for p in big)
    assert ids(big) == {p["id"] for p in everything if p["max_guests"] >= 8}


def test_max_price_keeps_cheap_places(client):
    everything = client.get("/api/places").json()
    cheap = client.get("/api/places", params={"max_price": "40"}).json()
    assert cheap and len(cheap) < len(everything)
    assert ids(cheap) == {p["id"] for p in everything if p["price"] <= 40}


def host_place(client, name, amenities):
    body = {"type": "farm", "city": "hama", "name": {"en": name}, "price": 50, "max_guests": 6, "amenities": amenities}
    place = client.post("/api/host/places", json=body).json()
    assert client.post(f"/api/host/places/{place['id']}/publish").status_code == 200
    return place["id"]


def test_amenities_must_all_be_there(client):
    account(client, "pool-host@example.com")
    both = host_place(client, "Pool and parking", ["pool", "parking"])
    pool_only = host_place(client, "Pool only", ["pool"])
    found = ids(client.get("/api/places", params={"amenities": "pool,parking"}).json())
    assert found == {both}
    found = ids(client.get("/api/places", params={"amenities": "pool"}).json())
    assert found == {both, pool_only}
    solar = client.get("/api/places", params={"amenities": "solar"}).json()
    assert solar and all("solar" in p["amenities"] for p in solar) and both not in ids(solar)


def test_filters_combine_and_apply_to_smart_search(client):
    found = client.get("/api/places", params={"guests": "4", "max_price": "60", "amenities": "wifi"}).json()
    assert all(p["max_guests"] >= 4 and p["price"] <= 60 and "wifi" in p["amenities"] for p in found)
    smart = client.get("/api/search", params={"q": "latakia", "max_price": "50", "amenities": "solar"}).json()["places"]
    assert all(p["price"] <= 50 and "solar" in p["amenities"] for p in smart)


@pytest.mark.parametrize("params", [
    {"guests": ""}, {"guests": "many"}, {"max_price": "-5"}, {"max_price": "cheap"},
    {"amenities": ""}, {"amenities": " , "}, {"unknown_filter": "1"},
])
def test_empty_bad_or_unknown_values_do_nothing(client, params):
    everything = client.get("/api/places").json()
    assert ids(client.get("/api/places", params=params).json()) == ids(everything)
