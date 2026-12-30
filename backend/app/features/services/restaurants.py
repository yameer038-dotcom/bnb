"""Restaurants: a table for a number of people, on a date and a time.

Each half hour from opening until an hour before closing can be reserved. `seats` is how many people the restaurant takes at
one time; pending and accepted requests hold them. Reserving costs nothing and nothing is paid online: the meal is paid at
the table, and `price_per_person` only says what to expect. The restaurant accepts or declines, like every request.
"""

from datetime import date, datetime, timedelta, timezone
from typing import Annotated, Literal

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, ConfigDict, Field, StringConstraints, field_validator, model_validator
from sqlalchemy import select
from sqlalchemy.orm import Session

from ...auth import optional_user
from ...booking_rules import refuse_too_far
from ...clock import SYRIA, syria_today
from ...db import get_db
from ...expiry import stale_clause
from ...models import User
from ...schemas import City, _drop_empty, _texts
from .bookings import PayDetails, create_booking
from .models import ServiceBooking, ServiceListing
from .provider import add_provider_routes
from .registry import register_attributes

SERVICE = "restaurants"
Cuisine = Literal["syrian", "grill", "seafood", "cafe", "sweets", "international"]
Time = Annotated[str, StringConstraints(pattern=r"^([01]\d|2[0-3]):(00|30)$")]
MAX_PARTY = 20
SITTING = 90  # minutes a table holds its seats
MAX_WAITING_TABLES = 10  # pending requests one guest may have: reserving is free, so it has to be capped

router = APIRouter(prefix="/api")


class RestaurantAttributes(BaseModel):
    """What a restaurant listing keeps in `attributes`."""

    model_config = ConfigDict(extra="forbid")

    cuisine: Cuisine
    opens: Time = "12:00"
    closes: Time = "23:00"
    seats: int = Field(40, ge=1, le=1000)  # people at one time
    price_per_person: int = Field(10, ge=0, le=500)  # US dollars, to expect; not charged
    closed_days: list[int] = []  # 0 Monday .. 6 Sunday
    family: bool = True

    @field_validator("closed_days")
    @classmethod
    def _days(cls, value: list[int]) -> list[int]:
        if any(d < 0 or d > 6 for d in value) or len(set(value)) > 6:
            raise ValueError("weekday")
        return sorted(set(value))

    @model_validator(mode="after")
    def _hours(self):
        if _closing(self.closes) - _minutes(self.opens) < 60:
            raise ValueError("bad_hours")
        return self


register_attributes(SERVICE, RestaurantAttributes)


def _now() -> str:
    return datetime.now(SYRIA).strftime("%H:%M")


def _minutes(time: str) -> int:
    return int(time[:2]) * 60 + int(time[3:])


def _closing(time: str) -> int:
    return _minutes(time) or 24 * 60  # "00:00" is midnight at the end of the day


def slots(attributes: dict) -> list[str]:
    """The times that can be reserved: every half hour, the last one an hour before closing."""
    first, last = _minutes(attributes["opens"]), _closing(attributes["closes"]) - 60
    return [f"{m // 60:02d}:{m % 60:02d}" for m in range(first, last + 1, 30)]


def _sitting(db: Session, listing_id: str, day: date, statuses: tuple[str, ...], ignore: str = "") -> list[tuple[int, int]]:
    """(start in minutes, people) of the requests that hold seats that day."""
    rows = db.scalars(select(ServiceBooking).where(
        ServiceBooking.listing_id == listing_id, ServiceBooking.status.in_(statuses), ServiceBooking.start_date == day,
        ServiceBooking.reference != ignore, ~stale_clause(ServiceBooking, ServiceBooking.start_date, datetime.now(timezone.utc), syria_today())))
    return [(_minutes((b.details or {}).get("time", "00:00")), (b.details or {}).get("people", 0)) for b in rows]


def _room(taken: list[tuple[int, int]], time: str, seats: int) -> int:
    """Seats free during the whole sitting that starts at `time`."""
    start = _minutes(time)
    moments = [start] + [t for t, _ in taken if start < t < start + SITTING]
    return seats - max(sum(n for t, n in taken if t <= m < t + SITTING) for m in moments)


def times_open(db: Session, listing: ServiceListing, day: date, people: int = 1) -> list[str]:
    """The times on that day with room for this many people; none on a closed day or one that has passed."""
    a = listing.attributes
    if day < syria_today() or day.weekday() in a.get("closed_days", []):
        return []
    taken = _sitting(db, listing.id, day, ("pending", "accepted"))
    now = _now() if day == syria_today() else ""
    return [t for t in slots(a) if t > now and _room(taken, t, a["seats"]) >= people]


def check_accept(db: Session, listing: ServiceListing, booking: ServiceBooking) -> None:
    """The restaurant may have changed its seats or hours since the request, or the time may have passed."""
    a, day, details = listing.attributes, booking.start_date, booking.details or {}
    time = details.get("time", "")
    if day.weekday() in a.get("closed_days", []):
        raise HTTPException(409, "closed_that_day")
    if time not in slots(a) or day == syria_today() and time <= _now():
        raise HTTPException(409, "not_at_that_time")
    if _room(_sitting(db, listing.id, day, ("accepted",), booking.reference), time, a["seats"]) < details.get("people", 0):
        raise HTTPException(409, "no_table")


class RestaurantOut(BaseModel):
    id: str
    service: str
    title: dict[str, str]
    about: dict[str, str]
    area: dict[str, str]
    city: str | None
    price: int | None  # per person, to expect
    provider_name: str | None
    status: str
    lat: float | None
    lng: float | None
    cuisine: str
    opens: str
    closes: str
    seats: int
    price_per_person: int
    closed_days: list[int]
    family: bool


def restaurant_out(db: Session, row: ServiceListing) -> RestaurantOut:
    owner = db.get(User, row.owner_id) if row.owner_id else None
    a = RestaurantAttributes.model_validate(row.attributes)
    return RestaurantOut(
        id=row.id, service=row.service, title=row.title, about=row.about or {}, area=row.area or {}, city=row.city, price=row.price,
        provider_name=row.provider_name or (owner.name if owner else None), status=row.status, lat=row.lat, lng=row.lng, **a.model_dump())


def find_restaurant(db: Session, restaurant_id: str) -> ServiceListing:
    row = db.get(ServiceListing, restaurant_id)
    if row is None or row.service != SERVICE or row.status != "live":
        raise HTTPException(404, "restaurant_not_found")
    return row


@router.get("/restaurants", response_model=list[RestaurantOut])
def restaurants(city: City | None = None, cuisine: Cuisine | None = None, day: date | None = None, people: int = Query(0, ge=0, le=1000),
                limit: int = Query(0, ge=0, le=100), db: Session = Depends(get_db)):
    """Live restaurants. With a day, only those with a free time for the group."""
    if day:
        refuse_too_far(day)
    query = select(ServiceListing).where(ServiceListing.service == SERVICE, ServiceListing.status == "live")
    if city:
        query = query.where(ServiceListing.city == city)
    results = []
    for row in db.scalars(query.order_by(ServiceListing.position, ServiceListing.created_at)):
        a = row.attributes
        if cuisine and a["cuisine"] != cuisine or people > min(a["seats"], MAX_PARTY) or day and not times_open(db, row, day, max(people, 1)):
            continue
        results.append(restaurant_out(db, row))
    return results[:limit] if limit else results


@router.get("/restaurants/{restaurant_id}", response_model=RestaurantOut)
def restaurant(restaurant_id: str, db: Session = Depends(get_db)):
    return restaurant_out(db, find_restaurant(db, restaurant_id))


@router.get("/restaurants/{restaurant_id}/times", response_model=list[str])
def times(restaurant_id: str, day: date, people: int = Query(1, ge=1, le=MAX_PARTY), db: Session = Depends(get_db)):
    refuse_too_far(day)
    return times_open(db, find_restaurant(db, restaurant_id), day, people)


class Table(BaseModel):
    restaurant_id: str
    date: date
    time: Time
    people: int = Field(ge=1, le=MAX_PARTY)


class TableRequest(Table, PayDetails):
    note: str = Field("", max_length=160)


class TableQuote(BaseModel):
    date: date
    time: str
    people: int
    total: float  # always 0: nothing is paid to reserve
    pay_now: float
    estimate: int  # the meal, to expect, paid at the table


class TableBooking(TableQuote):
    reference: str
    status: str
    demo: bool = True


def make_table_quote(db: Session, table: Table, check_seats: bool = True) -> TableQuote:
    row = find_restaurant(db, table.restaurant_id)
    if table.date < syria_today():
        raise HTTPException(400, "past_date")
    refuse_too_far(table.date)
    a = row.attributes
    if table.date.weekday() in a.get("closed_days", []):
        raise HTTPException(400, "closed_that_day")
    if table.time not in slots(a) or table.date == syria_today() and table.time <= _now():
        raise HTTPException(400, "not_at_that_time")
    if check_seats and table.time not in times_open(db, row, table.date, table.people):
        raise HTTPException(409, "no_table")
    return TableQuote(date=table.date, time=table.time, people=table.people, total=0, pay_now=0, estimate=a["price_per_person"] * table.people)


@router.post("/restaurants/quote", response_model=TableQuote)
def quote(table: Table, db: Session = Depends(get_db)):
    return make_table_quote(db, table)


@router.post("/restaurants/bookings", response_model=TableBooking, status_code=201)
def book(request: TableRequest, db: Session = Depends(get_db), user: User | None = Depends(optional_user)):
    """Ask for a table; it holds the seats until the restaurant answers."""
    result = make_table_quote(db, request, check_seats=False)
    details = {"time": request.time, "people": request.people, "note": request.note.strip()}

    def still_free() -> None:  # under the booking lock, after the "same request again" check
        mine = db.scalars(select(ServiceBooking).where(ServiceBooking.guest_id == user.id, ServiceBooking.service == SERVICE,
                                                       ServiceBooking.status.in_(("pending", "accepted")), ServiceBooking.start_date >= syria_today())).all()
        if any(b.listing_id == request.restaurant_id and b.start_date == request.date and b.details.get("time") == request.time for b in mine):
            raise HTTPException(409, "already_reserved")
        if sum(b.status == "pending" for b in mine) >= MAX_WAITING_TABLES:
            raise HTTPException(429, "too_many_requests")
        make_table_quote(db, request)

    booking = create_booking(db, find_restaurant(db, request.restaurant_id), request.date, request.date + timedelta(days=1),
                             details, 0, request, user, recheck=still_free)
    return TableBooking(**result.model_dump(), reference=booking.reference, status=booking.status)


class RestaurantIn(RestaurantAttributes):
    title: _texts(80) = {}
    about: _texts(2000) = {}
    area: _texts(80) = {}
    city: City

    _clean = field_validator("title", "about", "area")(_drop_empty)


add_provider_routes(router, service=SERVICE, path="restaurants", id_prefix="restaurant", body=RestaurantIn,
                    attributes=RestaurantAttributes, out=lambda db, row, draft=True: restaurant_out(db, row),
                    default_title=lambda data, host: host.name, price=lambda data: data["price_per_person"])
