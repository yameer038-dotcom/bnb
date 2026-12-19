"""Add the demo places to the database, or take them away again.

    python -m app.load_demo_places            # add, skipping ids already there
    python -m app.load_demo_places --remove   # delete demo places that have no bookings

Uses the database from DATABASE_URL (backend/bnb.db by default).
"""

import sys

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from .db import SessionLocal, init_db
from .settings import refuse_in_production
from .demo_places import make_demo_places
from .models import BookingRecord, Place

PREFIX = "demo-"


def add_demo_places(db: Session) -> int:
    """Insert the demo places that are not there yet, after all other places. Returns how many."""
    existing = set(db.scalars(select(Place.id).where(Place.id.like(f"{PREFIX}%"))))
    position = (db.scalar(select(func.max(Place.position))) or 0) + 1
    added = 0
    for fields in make_demo_places():
        if fields["id"] in existing:
            continue
        db.add(Place(position=position, **fields))
        position += 1
        added += 1
    db.commit()
    return added


def remove_demo_places(db: Session) -> tuple[int, int]:
    """Delete demo places without bookings. Returns (removed, kept because booked)."""
    booked = set(db.scalars(select(BookingRecord.place_id).where(BookingRecord.place_id.like(f"{PREFIX}%"))))
    removed = kept = 0
    for place in db.scalars(select(Place).where(Place.id.like(f"{PREFIX}%"))).all():
        if place.id in booked:
            kept += 1
        else:
            db.delete(place)
            removed += 1
    db.commit()
    return removed, kept


def main(argv: list[str]) -> None:
    if "--remove" not in argv:
        refuse_in_production("add example places")
    init_db()
    with SessionLocal() as db:
        if "--remove" in argv:
            removed, kept = remove_demo_places(db)
            print(f"Removed {removed} demo places" + (f", kept {kept} that have bookings." if kept else "."))
        else:
            print(f"Added {add_demo_places(db)} demo places.")


if __name__ == "__main__":
    main(sys.argv[1:])
