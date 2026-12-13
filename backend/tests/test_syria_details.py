from app.data import HEATING, PLACES
from app.demo_places import make_demo_places

from .helpers import account, live_place, sign_in

DETAILS = ("power_hours", "generator", "water_tank", "heating", "families_only")


def _ids(client, **params):
    return {p["id"] for p in client.get("/api/places", params=params).json()}


def _set(client, place_id, **fields):
    from app.db import SessionLocal
    from app.models import Place

    with SessionLocal() as db:
        place = db.get(Place, place_id)
        for name, value in fields.items():
            setattr(place, name, value)
        db.commit()


# Place details


def test_example_places_show_their_details(client):
    place = client.get("/api/places/farm-with-pool").json()
    assert place["power_hours"] == 6 and place["generator"] is True and place["water_tank"] is True
    assert place["heating"] == "diesel" and place["families_only"] is True
    for p in client.get("/api/places").json():
        assert all(field in p for field in DETAILS)


def test_host_sets_details(client):
    account(client, "host@example.com")
    place_id = live_place(client)
    body = {"power_hours": 8, "generator": True, "water_tank": False, "heating": "wood", "families_only": True}
    response = client.patch(f"/api/host/places/{place_id}", json=body)
    assert response.status_code == 200
    assert {k: response.json()[k] for k in DETAILS} == body
    assert client.get(f"/api/places/{place_id}").json()["heating"] == "wood"
    # Fields left out stay as they were; null clears one.
    assert client.patch(f"/api/host/places/{place_id}", json={"power_hours": None}).json()["generator"] is True


def test_new_place_details_start_empty(client):
    account(client, "host@example.com")
    place = client.post("/api/host/places", json={"type": "house", "city": "homs", "name": {"en": "Plain"}}).json()
    assert all(place[k] is None for k in DETAILS)


def test_power_hours_must_be_0_to_24(client):
    account(client, "host@example.com")
    place_id = live_place(client)
    for bad in (-1, 25, 100, "lots"):
        assert client.patch(f"/api/host/places/{place_id}", json={"power_hours": bad}).status_code == 422, bad
    for good in (0, 24):
        assert client.patch(f"/api/host/places/{place_id}", json={"power_hours": good}).status_code == 200


def test_heating_must_be_known(client):
    account(client, "host@example.com")
    place_id = live_place(client)
    assert client.patch(f"/api/host/places/{place_id}", json={"heating": "nuclear"}).status_code == 422
    for kind in HEATING:
        assert client.patch(f"/api/host/places/{place_id}", json={"heating": kind}).json()["heating"] == kind


# Filters


def test_power24_filter(client):
    account(client, "host@example.com")
    grid = live_place(client)
    _set(client, grid, power_hours=24, generator=False, amenities=[])
    dark = live_place(client)
    _set(client, dark, power_hours=4, generator=False, amenities=["wifi"])
    generator = live_place(client)
    _set(client, generator, power_hours=2, generator=True, amenities=[])
    unknown = live_place(client)  # nothing said: not counted as power all day
    _set(client, unknown, amenities=[])

    found = _ids(client, power24="1")
    assert {grid, generator} <= found
    assert dark not in found and unknown not in found
    assert "courtyard-house" in found  # the examples have solar
    assert {dark, unknown} <= _ids(client)
    in_search = {p["id"] for p in client.get("/api/search", params={"q": "farm hama", "power24": "1"}).json()["places"]}
    assert generator in in_search and dark not in in_search


def test_families_filter(client):
    found = _ids(client, families="1")
    expected = {p["id"] for p in PLACES if p["families_only"]}
    assert found == expected and found
    assert len(_ids(client)) > len(found)
    in_search = client.get("/api/search", params={"q": "farm", "families": "true"}).json()["places"]
    assert in_search and all(p["families_only"] for p in in_search)


def test_unset_filters_change_nothing(client):
    assert _ids(client, power24="0", families="") == _ids(client)


# Saved places


def test_save_list_and_unsave(client):
    account(client, "guest@example.com", role="guest")
    assert client.get("/api/saved").json() == []
    assert client.put("/api/saved/stone-house").status_code == 204
    assert client.put("/api/saved/farm-with-pool").status_code == 204
    saved = client.get("/api/saved").json()
    assert [p["id"] for p in saved] == ["farm-with-pool", "stone-house"]  # last saved first
    assert saved[0]["families_only"] is True
    assert client.delete("/api/saved/farm-with-pool").status_code == 204
    assert [p["id"] for p in client.get("/api/saved").json()] == ["stone-house"]
    assert client.delete("/api/saved/farm-with-pool").status_code == 204  # already gone: fine


def test_saving_twice_keeps_one(client):
    account(client, "guest@example.com", role="guest")
    for _ in range(3):
        assert client.put("/api/saved/stone-house").status_code == 204
    assert [p["id"] for p in client.get("/api/saved").json()] == ["stone-house"]


def test_saved_places_are_your_own(client):
    account(client, "a@example.com", role="guest")
    client.put("/api/saved/stone-house")
    account(client, "b@example.com", role="guest")
    assert client.get("/api/saved").json() == []
    client.put("/api/saved/valley-chalet")
    client.delete("/api/saved/stone-house")  # cannot remove someone else's
    sign_in(client, "a@example.com")
    assert [p["id"] for p in client.get("/api/saved").json()] == ["stone-house"]


def test_saving_needs_sign_in_and_a_live_place(client):
    client.cookies.clear()
    assert client.get("/api/saved").status_code == 401
    assert client.put("/api/saved/stone-house").status_code == 401
    assert client.delete("/api/saved/stone-house").status_code == 401
    account(client, "guest@example.com", role="guest")
    assert client.put("/api/saved/nowhere").status_code == 404
    account(client, "host@example.com")
    draft = client.post("/api/host/places", json={"type": "house", "city": "homs", "name": {"en": "Draft"}}).json()["id"]
    assert client.put(f"/api/saved/{draft}").status_code == 404


def test_deleted_place_leaves_saved_lists(client):
    account(client, "host@example.com")
    place_id = live_place(client)
    client.put(f"/api/saved/{place_id}")
    assert [p["id"] for p in client.get("/api/saved").json()] == [place_id]
    assert client.delete(f"/api/host/places/{place_id}").status_code == 204
    assert client.get("/api/saved").json() == []


# Demo data


def test_example_places_have_sensible_details():
    for p in PLACES:
        assert 0 <= p["power_hours"] <= 24 and p["heating"] in HEATING, p["id"]
        assert isinstance(p["generator"], bool) and isinstance(p["water_tank"], bool)
        assert not p["families_only"] or p["type"] in ("farm", "chalet")


def test_demo_places_have_sensible_details():
    places = make_demo_places()
    for p in places:
        assert isinstance(p["power_hours"], int) and 0 <= p["power_hours"] <= 24, p
        assert p["heating"] in HEATING, p
        assert all(isinstance(p[k], bool) for k in ("generator", "water_tank", "families_only")), p
        if p["families_only"]:
            assert p["type"] in ("farm", "chalet"), p
    families = [p for p in places if p["families_only"]]
    assert {p["type"] for p in families} == {"farm", "chalet"}
    assert len(families) < len(places) / 3
    # A mix: some places have power all day, some don't, and hours vary.
    all_day = [p for p in places if p["power_hours"] == 24 or p["generator"] or "solar" in p["amenities"]]
    assert len(places) / 2 < len(all_day) < len(places)
    assert len({p["power_hours"] for p in places}) >= 5
    assert len({p["heating"] for p in places}) >= 4
    # Solar is usually paired with a generator or full grid power.
    solar = [p for p in places if "solar" in p["amenities"]]
    assert sum(p["generator"] or p["power_hours"] == 24 for p in solar) > len(solar) / 2


def test_demo_details_are_deterministic_and_keep_other_fields():
    assert make_demo_places() == make_demo_places()
    first = make_demo_places()[0]
    assert set(DETAILS) <= set(first)
