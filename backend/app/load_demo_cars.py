"""Add the example cars to the database, or take them away again.

    python -m app.load_demo_cars            # add, skipping ids already there
    python -m app.load_demo_cars --remove   # delete example cars that have no bookings

Uses the database from DATABASE_URL (backend/bnb.db by default). A new database gets them by itself.
"""

import sys

from .db import SessionLocal, init_db
from .settings import refuse_in_production
from .features.services.demo_cars import add_demo_cars, remove_demo_cars


def main(argv: list[str]) -> None:
    if "--remove" not in argv:
        refuse_in_production("add example cars")
    init_db()
    with SessionLocal() as db:
        if "--remove" in argv:
            removed, kept = remove_demo_cars(db)
            print(f"Removed {removed} example cars" + (f", kept {kept} that have bookings." if kept else "."))
        else:
            print(f"Added {add_demo_cars(db)} example cars.")


if __name__ == "__main__":
    main(sys.argv[1:])
