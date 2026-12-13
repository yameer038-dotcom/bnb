from app.db import SessionLocal
from app.demo_backfill import fill_details
from app.models import Place


def test_empty_details_are_filled_and_set_ones_kept(client):
    with SessionLocal() as db:
        farm = db.get(Place, "farm-with-pool")
        house = db.get(Place, "courtyard-house")
        farm.power_hours, farm.day_use_price = None, None
        house.power_hours = 2  # set by someone: must stay
        db.commit()

        assert fill_details(db) >= 2
        db.refresh(farm)
        db.refresh(house)
        assert farm.power_hours == 6 and farm.day_use_price == 35
        assert house.power_hours == 2


def test_day_use_search_finds_farms(client):
    found = client.get("/api/places", params={"day_use": "1"}).json()
    assert {p["id"] for p in found} >= {"farm-with-pool", "riverside-farmhouse"}
