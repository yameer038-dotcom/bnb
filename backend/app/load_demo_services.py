"""Add the example cars, drivers and guides to the database, or take them away again.

    python -m app.load_demo_services            # add, skipping ids already there
    python -m app.load_demo_services --remove   # delete examples that have no bookings

Uses the database from DATABASE_URL (backend/bnb.db by default). A new database gets them by itself.
"""

import sys

from .db import SessionLocal, init_db
from .settings import refuse_in_production
from .features.services.demo_services import add_demo_services, remove_demo_services


def main(argv: list[str]) -> None:
    if "--remove" not in argv:
        refuse_in_production("add example services")
    init_db()
    with SessionLocal() as db:
        if "--remove" in argv:
            removed, kept = remove_demo_services(db)
            print(f"Removed {removed} examples" + (f", kept {kept} that have bookings." if kept else "."))
        else:
            print(f"Added {add_demo_services(db)} examples.")


if __name__ == "__main__":
    main(sys.argv[1:])
