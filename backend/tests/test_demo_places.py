from app.data import AMENITIES, CITIES, TYPES
from app.demo_places import COASTAL_CITIES, GUESTS, PRICES, make_demo_places

from .helpers import account, book

LANGUAGES = {"en", "ar", "fr", "de"}


def test_hundred_places_with_unique_ids():
    places = make_demo_places()
    assert len(places) == 100
    ids = [p["id"] for p in places]
    assert len(set(ids)) == 100
    assert ids[0] == "demo-001" and ids[-1] == "demo-100"


def test_same_seed_same_places():
    assert make_demo_places() == make_demo_places()
    assert make_demo_places(seed=1) != make_demo_places(seed=2)


def test_every_text_in_all_four_languages():
    for place in make_demo_places():
        for field in ("name", "where", "about"):
            assert set(place[field]) == LANGUAGES, (place["id"], field)
            assert all(text.strip() for text in place[field].values()), (place["id"], field)


def test_fields_are_sensible():
    places = make_demo_places()
    for p in places:
        assert p["type"] in TYPES and p["city"] in CITIES
        low, high = PRICES[p["type"]]
        assert low <= p["price"] <= high, p
        assert GUESTS[p["type"]][0] <= p["max_guests"] <= GUESTS[p["type"]][1]
        assert 2 <= p["max_guests"] <= 12
        assert 1 <= p["bedrooms"] and p["max_guests"] <= p["bedrooms"] * 3, p
        assert set(p["amenities"]) <= set(AMENITIES)
        assert p["status"] == "live" and p["owner_id"] is None
    assert {p["type"] for p in places} == set(TYPES)
    assert not all("solar" in p["amenities"] for p in places)
    pools = [p["type"] for p in places if "pool" in p["amenities"]]
    assert pools.count("farm") > len(pools) / 2


def test_sea_only_in_coastal_cities():
    sea = [p for p in make_demo_places() if p["type"] == "sea"]
    assert sea
    assert {p["city"] for p in sea} <= COASTAL_CITIES


def _demo_ids(client):
    return [p["id"] for p in client.get("/api/places").json() if p["id"].startswith("demo-")]


def test_loading_twice_adds_nothing_the_second_time(client):
    from app.db import SessionLocal
    from app.load_demo_places import add_demo_places

    before = len(client.get("/api/places").json())
    with SessionLocal() as db:
        assert add_demo_places(db) == 100
        assert add_demo_places(db) == 0
    assert len(client.get("/api/places").json()) == before + 100
    # Demo places come after the examples.
    assert client.get("/api/places").json()[before]["id"] == "demo-001"


def test_search_still_works_with_demo_places(client):
    from app.db import SessionLocal
    from app.load_demo_places import add_demo_places

    with SessionLocal() as db:
        add_demo_places(db)
    found = client.get("/api/places", params={"q": "chalet latakia"}).json()
    expected = [p for p in make_demo_places() if p["type"] == "chalet" and p["city"] == "latakia"]
    assert len(found) > len(expected) > 0  # the demo ones plus the example mountain chalet
    assert all(p["type"] == "chalet" and p["city"] == "latakia" for p in found)
    assert all(p["type"] == "sea" for p in client.get("/api/places", params={"q": "بحر"}).json())


def test_remove_keeps_booked_demo_places(client):
    from app.db import SessionLocal
    from app.load_demo_places import add_demo_places, remove_demo_places

    with SessionLocal() as db:
        add_demo_places(db)
    account(client, "guest@example.com", role="guest")
    assert book(client, "demo-001").status_code == 201
    with SessionLocal() as db:
        assert remove_demo_places(db) == (99, 1)
    assert _demo_ids(client) == ["demo-001"]
    assert client.get("/api/places/courtyard-house").status_code == 200
