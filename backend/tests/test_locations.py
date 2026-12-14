import math

from app.locations import AREAS, CITY_CENTRES, SPREAD, approx_location
from tests.helpers import account, live_place


def km(a, b):
    return math.dist(a, b) * 111


def test_places_get_pins_near_their_area(client):
    places = {p["id"]: p for p in client.get("/api/places").json()}
    courtyard = places["courtyard-house"]  # Old City, Damascus
    assert km((courtyard["lat"], courtyard["lng"]), AREAS["damascus"]["old city"]) < 1
    chalet = places["mountain-chalet"]  # Slunfeh, Latakia
    assert km((chalet["lat"], chalet["lng"]), AREAS["latakia"]["slunfeh"]) < 1


def test_pins_are_stable_and_spread_out():
    a = approx_location("p-1", "latakia", {"en": "Corniche, Latakia"})
    assert a == approx_location("p-1", "latakia", {"en": "Corniche, Latakia"})
    b = approx_location("p-2", "latakia", {"en": "Corniche, Latakia"})
    assert a != b and km(a, b) < 2 * SPREAD * 111 * 1.5


def test_unknown_area_falls_back_to_the_city(client):
    account(client, "host@example.com")
    place_id = live_place(client)  # a farm in Hama with no area given
    found = client.get(f"/api/places/{place_id}").json()
    assert km((found["lat"], found["lng"]), CITY_CENTRES["hama"]) < 1


def test_meta_gives_city_centres(client):
    cities = client.get("/api/meta").json()["cities"]
    assert all(len(row["centre"]) == 2 for row in cities.values())
    assert "aliases" not in cities["damascus"]
