"""Fill in details added after the example and demo places were saved.

Columns added later (power and water, families only, day use) start empty on places
already in a database. On startup, the example places and the demo places (ids
demo-001 ...) get those values from the code that makes them, but only where a
value is still empty and the place has no host, so nothing anyone set is changed.
"""

from .models import Place

FIELDS = ("power_hours", "generator", "water_tank", "heating", "families_only", "day_use_price", "day_start", "day_end")


def known_values() -> dict[str, dict]:
    from .data import PLACES
    from .demo_places import make_demo_places

    return {p["id"]: p for p in [*PLACES, *make_demo_places()]}


def fill_details(db) -> int:
    values = known_values()
    changed = 0
    for place in db.query(Place).filter(Place.id.in_(list(values)), Place.owner_id.is_(None)):
        for field in FIELDS:
            if hasattr(place, field) and getattr(place, field) is None and values[place.id].get(field) is not None:
                setattr(place, field, values[place.id][field])
                changed += 1
    if changed:
        db.commit()
    return changed
