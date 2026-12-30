"""Services besides stays: car rental, transport, tourist guides and a trip planner.

- registry.py: the list of services (GET /api/services) and each one's attribute check
- models.py: generic tables for listings and bookings of any service
- bookings.py: booking requests for any service, with the stay rules (accept, payments, cancel)
- cars.py: car rental (search, quotes, booking, providers' cars)
- transport.py: drivers for airport pick-ups and rides between cities
- guides.py: tourist guides for half or full days
- events.py: events with tickets (dates or every week, seats per date)
- restaurants.py: tables by date and time, free to reserve
- trips.py: a trip plan made of the other services (GET /api/trip-plan)
- demo_cars.py, demo_services.py: example cars, drivers and guides

A new service adds its module here, registers its attribute model, and reuses the
tables and booking rules. See docs/FEATURES.md.
"""

from fastapi import APIRouter
from sqlalchemy import event, func, inspect, select

from . import cars, events, guides, restaurants, transport, trips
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
router.include_router(transport.router)
router.include_router(guides.router)
router.include_router(events.router)
router.include_router(restaurants.router)
router.include_router(trips.router)


@event.listens_for(ServiceListing.__table__, "after_create")
def _example_cars(table, connection, **_):
    """A new database (no places yet) starts with the example cars, drivers and guides, like the example places."""
    from ...models import Place
    from ...settings import production
    from .demo_services import make_demo_services

    if production():
        return  # the live site starts empty (OPS-02)
    if inspect(connection).has_table("places") and connection.scalar(select(func.count()).select_from(Place)):
        return
    connection.execute(table.insert(), make_demo_services())
