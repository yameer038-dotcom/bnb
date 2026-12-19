"""Transport: airport pick-ups and rides between cities, with a driver and a vehicle.

A driver is based in one city and sets fixed prices (US dollars, per ride, for the
whole vehicle): to each airport they serve, to other cities, and for a ride inside
their own city. A ride goes either way on a route that starts or ends in the driver's
city. 10% is paid online and the rest in cash to the driver, like every booking.
A ride doesn't hold the driver's day: they can take several, and accept or decline.
"""

from datetime import date, timedelta
from typing import Annotated, Literal

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, ConfigDict, Field, StringConstraints, field_validator
from sqlalchemy import select
from sqlalchemy.orm import Session

from ...clock import syria_today
from ...auth import optional_user
from ...data import CITIES
from ...db import get_db
from ...models import User
from ...schemas import City, _drop_empty, _texts
from .bookings import PayDetails, create_booking, split
from .cars import DriverLanguage
from .models import ServiceListing
from .provider import add_provider_routes
from .registry import register_attributes

SERVICE = "transport"
AIRPORTS = ("damascus", "aleppo", "latakia")
Vehicle = Literal["sedan", "suv", "van", "minibus"]
Airport = Literal[AIRPORTS]
Point = Literal[tuple(CITIES) + tuple(f"airport_{a}" for a in AIRPORTS)]  # a city, or an airport
Fee = Annotated[int, Field(ge=1, le=1000)]
Name = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=40)]
Time = Annotated[str, StringConstraints(pattern=r"^([01]\d|2[0-3]):[0-5]\d$")]

router = APIRouter(prefix="/api")


class TransportAttributes(BaseModel):
    """What a driver's listing keeps in `attributes`."""

    model_config = ConfigDict(extra="forbid")

    vehicle: Vehicle
    make_model: Name
    seats: int = Field(ge=1, le=30)  # passengers
    languages: list[DriverLanguage] = []
    airport_prices: dict[Airport, Fee] = {}  # between the driver's city and that airport
    city_prices: dict[City, Fee] = {}  # between the driver's city and another city
    in_city_price: Fee | None = None  # a ride inside the driver's city

    _unique = field_validator("languages")(lambda value: list(dict.fromkeys(value)))


register_attributes(SERVICE, TransportAttributes)


def route_price(driver: ServiceListing, start: str, end: str) -> int | None:
    """The driver's price from start to end, or None if they don't drive it."""
    base, a = driver.city, driver.attributes
    if start == end:
        return a.get("in_city_price") if start == base else None
    for here, there in ((start, end), (end, start)):
        if here == base:
            if there.startswith("airport_"):
                return (a.get("airport_prices") or {}).get(there.removeprefix("airport_"))
            return (a.get("city_prices") or {}).get(there)
    return None


class DriverOut(BaseModel):
    id: str
    service: str
    title: dict[str, str]
    about: dict[str, str]
    area: dict[str, str]
    city: str | None
    provider_name: str | None
    verified: bool = False  # the provider has the verified tick
    status: str
    vehicle: str
    make_model: str
    seats: int
    languages: list[str]
    airport_prices: dict[str, int]
    city_prices: dict[str, int]
    in_city_price: int | None
    ride_price: int | None = None  # only for a searched route


def driver_out(db: Session, driver: ServiceListing, price: int | None = None) -> DriverOut:
    owner = db.get(User, driver.owner_id) if driver.owner_id else None
    attributes = TransportAttributes.model_validate(driver.attributes).model_dump()
    # A price from the driver's own city to itself is a left-over from changing the base city: it is not a route.
    attributes["city_prices"] = {c: p for c, p in attributes["city_prices"].items() if c != driver.city}
    return DriverOut(
        id=driver.id, service=driver.service, title=driver.title, about=driver.about or {}, area=driver.area or {},
        city=driver.city, provider_name=driver.provider_name or (owner.name if owner else None), status=driver.status, verified=_verified(db, driver.owner_id),
        **attributes, ride_price=price,
    )


def find_driver(db: Session, driver_id: str) -> ServiceListing:
    driver = db.get(ServiceListing, driver_id)
    if driver is None or driver.service != SERVICE or driver.status != "live":
        raise HTTPException(404, "driver_not_found")
    return driver


@router.get("/transport", response_model=list[DriverOut])
def drivers(start: Point | None = None, end: Point | None = None, passengers: int = 0, vehicle: Vehicle | None = None,
            city: City | None = None, limit: int = Query(0, ge=0, le=100), db: Session = Depends(get_db)):
    """Live drivers. With start and end, only those who drive that route, cheapest first."""
    query = select(ServiceListing).where(ServiceListing.service == SERVICE, ServiceListing.status == "live")
    if city:
        query = query.where(ServiceListing.city == city)
    results = []
    for driver in db.scalars(query.order_by(ServiceListing.position, ServiceListing.created_at)):
        a = driver.attributes
        if passengers and a["seats"] < passengers or vehicle and a["vehicle"] != vehicle:
            continue
        price = route_price(driver, start, end) if start and end else None
        if start and end and price is None:
            continue
        results.append(driver_out(db, driver, price))
    if start and end:
        results.sort(key=lambda d: d.ride_price)
    return results[:limit] if limit else results


@router.get("/transport/{driver_id}", response_model=DriverOut)
def driver(driver_id: str, db: Session = Depends(get_db)):
    return driver_out(db, find_driver(db, driver_id))


class Ride(BaseModel):
    driver_id: str
    date: date
    time: Time = "12:00"
    start: Point
    end: Point
    passengers: int = Field(1, ge=1, le=30)
    flight: str = Field("", max_length=20)  # for airport pick-ups
    note: str = Field("", max_length=160)  # where exactly to meet


class RideRequest(Ride, PayDetails):
    pass


class RideQuote(BaseModel):
    price: int
    total: float
    pay_now: float
    pay_on_ride: float


class RideBooking(RideQuote):
    reference: str
    status: str
    demo: bool = True


def make_ride_quote(db: Session, ride: Ride) -> RideQuote:
    driver = find_driver(db, ride.driver_id)
    if ride.date < syria_today():
        raise HTTPException(400, "past_date")
    if ride.date > syria_today() + timedelta(days=365):
        raise HTTPException(400, "too_far")
    if ride.passengers > driver.attributes["seats"]:
        raise HTTPException(400, "too_many_passengers")
    price = route_price(driver, ride.start, ride.end)
    if price is None:
        raise HTTPException(400, "no_route")
    pay_now, later = split(price)
    return RideQuote(price=price, total=price, pay_now=pay_now, pay_on_ride=later)


@router.post("/transport/quote", response_model=RideQuote)
def quote(ride: Ride, db: Session = Depends(get_db)):
    return make_ride_quote(db, ride)


@router.post("/transport/bookings", response_model=RideBooking, status_code=201)
def book(request: RideRequest, db: Session = Depends(get_db), user: User | None = Depends(optional_user)):
    """Save a pending ride request. Demo only: nothing is charged."""
    result = make_ride_quote(db, request)
    details = request.model_dump(include={"time", "start", "end", "passengers", "flight", "note"})
    booking = create_booking(db, find_driver(db, request.driver_id), request.date, request.date + timedelta(days=1),
                             details, result.total, request, user)
    return RideBooking(**result.model_dump(), reference=booking.reference, status=booking.status)


# Drivers' own listings (#/provider/rides): any host can offer rides.


class DriverIn(TransportAttributes):
    title: _texts(80) = {}  # the driver's name and car, written by them
    about: _texts(2000) = {}
    area: _texts(80) = {}
    city: City

    _clean = field_validator("title", "about", "area")(_drop_empty)


add_provider_routes(router, service=SERVICE, path="transport", id_prefix="ride", body=DriverIn,
                    attributes=TransportAttributes, out=lambda db, row, draft=True: driver_out(db, row),
                    default_title=lambda data, host: f"{host.name}, {data['make_model']}")


def _verified(db, owner_id) -> bool:
    from ..verification import is_verified

    return is_verified(db, owner_id)
