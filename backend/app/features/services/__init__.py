"""Services besides stays: car rental now; transport, guides and a trip planner later.

- registry.py: the list of services (GET /api/services) and each one's attribute check
- models.py: generic tables for listings and bookings of any service
- bookings.py: booking requests for any service, with the stay rules (accept, payments, cancel)
- cars.py: car rental (search, quotes, booking, providers' cars)
- demo_cars.py: example cars

A new service adds its module here, registers its attribute model, and reuses the
tables and booking rules. See docs/FEATURES.md.
"""

from fastapi import APIRouter
from sqlalchemy import event, func, inspect, select

from . import cars
from .bookings import admin_router
from .bookings import router as bookings_router
from .models import ServiceListing
from .registry import SERVICES

router = APIRouter()


@router.get("/api/services")
def services():
    return [service.public() for service in SERVICES.values()]


router.include_router(bookings_router)
router.include_router(admin_router)
router.include_router(cars.router)


@event.listens_for(ServiceListing.__table__, "after_create")
def _example_cars(table, connection, **_):
    """A new database (no places yet) starts with the example cars, like the example places."""
    from ...models import Place
    from .demo_cars import make_demo_cars

    if inspect(connection).has_table("places") and connection.scalar(select(func.count()).select_from(Place)):
        return
    connection.execute(table.insert(), make_demo_cars())
