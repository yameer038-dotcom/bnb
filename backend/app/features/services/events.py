"""Events: concerts, heritage nights, food fairs, festivals and family shows, with tickets.

An event happens on chosen dates, or every week on chosen weekdays (from a first day,
until an optional last day), at one time. Each date has the same number of seats.
Tickets are standard (required), VIP or child, each with its price in US dollars.
Booking: a date and how many of each ticket; the server checks the date is one of the
event's and that enough seats are left (pending and accepted requests hold seats).
10% online, the rest at the door, like every booking.
"""

from datetime import date, datetime, timedelta, timezone
from typing import Annotated, Literal

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, ConfigDict, Field, StringConstraints, field_validator, model_validator
from sqlalchemy import select
from sqlalchemy.orm import Session

from ...clock import syria_today
from ...expiry import stale_clause
from ...auth import optional_user
from ...db import get_db
from ...models import User
from ...schemas import City, _drop_empty, _texts
from .bookings import PayDetails, create_booking, split
from .models import ServiceBooking, ServiceListing
from .provider import add_provider_routes
from .registry import register_attributes

SERVICE = "events"
Category = Literal["music", "heritage", "food", "festival", "family", "sport", "art"]
TicketType = Literal["standard", "vip", "child"]
Time = Annotated[str, StringConstraints(pattern=r"^([01]\d|2[0-3]):[0-5]\d$")]
Price = Annotated[int, Field(ge=0, le=1000)]
AHEAD = 120  # days of dates shown and bookable

router = APIRouter(prefix="/api")


class EventAttributes(BaseModel):
    """What an event listing keeps in `attributes`."""

    model_config = ConfigDict(extra="forbid")

    category: Category
    time: Time = "19:00"
    hours: int = Field(2, ge=1, le=24)
    dates: list[date] = Field([], max_length=60)  # one-off dates
    weekdays: list[int] = []  # 0 Monday .. 6 Sunday, for an event every week
    first_day: date | None = None  # the weekly event starts (today when left out)
    last_day: date | None = None  # and ends (no end when left out)
    tickets: dict[TicketType, Price]
    capacity: int = Field(ge=1, le=20_000)  # seats per date
    family: bool = True  # fine for children

    _sorted = field_validator("dates")(lambda value: sorted(set(value)))

    @field_validator("weekdays")
    @classmethod
    def _days(cls, value: list[int]) -> list[int]:
        if any(d < 0 or d > 6 for d in value):
            raise ValueError("weekday")
        return sorted(set(value))

    @model_validator(mode="after")
    def _when_and_price(self):
        if not self.dates and not self.weekdays:
            raise ValueError("needs dates or weekdays")
        if "standard" not in self.tickets:
            raise ValueError("needs a standard ticket")
        if self.first_day and self.last_day and self.last_day < self.first_day:
            raise ValueError("last day before first day")  # BE5-15: it could never be booked
        return self


register_attributes(SERVICE, EventAttributes)


def occurrences(attributes: dict, start: date, end: date) -> list[date]:
    """The event's dates from start to end (both included)."""
    found = {d for d in (date.fromisoformat(str(x)) for x in attributes.get("dates") or []) if start <= d <= end}
    weekdays = attributes.get("weekdays") or []
    if weekdays:
        first = max(start, date.fromisoformat(str(attributes["first_day"])) if attributes.get("first_day") else start)
        last = min(end, date.fromisoformat(str(attributes["last_day"])) if attributes.get("last_day") else end)
        # A counted loop: `day += 1` after date.max is an OverflowError (a 500 for the last day of time, BE5-10).
        for i in range(max((last - first).days + 1, 0)):
            day = first + timedelta(days=i)
            if day.weekday() in weekdays:
                found.add(day)
    return sorted(found)


def seats_taken(db: Session, event_id: str, days: list[date]) -> dict[date, int]:
    """Seats held on each day by pending and accepted requests."""
    taken = {d: 0 for d in days}
    if not days:
        return taken
    rows = db.scalars(select(ServiceBooking).where(
        ServiceBooking.listing_id == event_id, ServiceBooking.status.in_(("pending", "accepted")),
        ServiceBooking.start_date.in_(days),
        ~stale_clause(ServiceBooking, ServiceBooking.start_date, datetime.now(timezone.utc), syria_today())))
    for booking in rows:
        taken[booking.start_date] += sum((booking.details or {}).get("tickets", {}).values())
    return taken


class EventDate(BaseModel):
    date: date
    seats_left: int


class EventOut(BaseModel):
    id: str
    service: str
    title: dict[str, str]
    about: dict[str, str]
    area: dict[str, str]  # the venue
    city: str | None
    price: int | None  # the standard ticket
    provider_name: str | None
    status: str
    lat: float | None
    lng: float | None
    category: str
    time: str
    hours: int
    tickets: dict[str, int]
    capacity: int
    family: bool
    dates: list[str]
    weekdays: list[int]
    first_day: str | None
    last_day: str | None
    upcoming: list[EventDate] = []  # the next dates in the search's range, with seats left


def event_out(db: Session, event: ServiceListing, start: date | None = None, end: date | None = None, limit: int = 8) -> EventOut:
    owner = db.get(User, event.owner_id) if event.owner_id else None
    a = EventAttributes.model_validate(event.attributes)
    start = max(start or syria_today(), syria_today())
    end = min(end or start + timedelta(days=AHEAD), syria_today() + timedelta(days=AHEAD * 3))  # from the chosen start, not from today (BE5-05)
    days = occurrences(event.attributes, start, end)[:limit]
    taken = seats_taken(db, event.id, days)
    return EventOut(
        id=event.id, service=event.service, title=event.title, about=event.about or {}, area=event.area or {},
        city=event.city, price=event.price, provider_name=event.provider_name or (owner.name if owner else None),
        status=event.status, lat=event.lat, lng=event.lng, category=a.category, time=a.time, hours=a.hours,
        tickets=a.tickets, capacity=a.capacity, family=a.family, dates=[str(d) for d in a.dates], weekdays=a.weekdays,
        first_day=str(a.first_day) if a.first_day else None, last_day=str(a.last_day) if a.last_day else None,
        upcoming=[EventDate(date=d, seats_left=max(0, a.capacity - taken[d])) for d in days],
    )


def find_event(db: Session, event_id: str) -> ServiceListing:
    event = db.get(ServiceListing, event_id)
    if event is None or event.service != SERVICE or event.status != "live":
        raise HTTPException(404, "event_not_found")
    return event


@router.get("/events", response_model=list[EventOut])
def events(city: City | None = None, category: Category | None = None, start: date | None = None, end: date | None = None,
           family: bool = False, limit: int = Query(0, ge=0, le=100), db: Session = Depends(get_db)):
    """Live events with a date between start and end (the next months by default), soonest first."""
    if start and end and end < start:
        raise HTTPException(400, "bad_dates")
    query = select(ServiceListing).where(ServiceListing.service == SERVICE, ServiceListing.status == "live")
    if city:
        query = query.where(ServiceListing.city == city)
    results = []
    for event in db.scalars(query.order_by(ServiceListing.position, ServiceListing.created_at)):
        a = event.attributes
        if category and a["category"] != category or family and not a.get("family"):
            continue
        out = event_out(db, event, start, end, limit=4)
        if out.upcoming:
            results.append(out)
    results.sort(key=lambda e: e.upcoming[0].date)
    return results[:limit] if limit else results


@router.get("/events/{event_id}", response_model=EventOut)
def event(event_id: str, db: Session = Depends(get_db)):
    return event_out(db, find_event(db, event_id), limit=60)


class Tickets(BaseModel):
    event_id: str
    date: date
    tickets: dict[TicketType, Annotated[int, Field(ge=0, le=50)]]

    @field_validator("tickets")
    @classmethod
    def _some(cls, value: dict) -> dict:
        value = {k: n for k, n in value.items() if n}
        if not value:
            raise ValueError("no tickets")
        return value


class TicketsRequest(Tickets, PayDetails):
    pass


class TicketQuote(BaseModel):
    lines: list[dict]  # type, count, price, total
    count: int
    time: str
    total: float
    pay_now: float
    pay_at_door: float
    seats_left: int


class TicketBooking(TicketQuote):
    reference: str
    status: str
    demo: bool = True


def make_ticket_quote(db: Session, order: Tickets, check_seats: bool = True) -> TicketQuote:
    event = find_event(db, order.event_id)
    a = event.attributes
    if order.date < syria_today():
        raise HTTPException(400, "past_date")
    if order.date > syria_today() + timedelta(days=AHEAD * 3) or order.date not in occurrences(a, order.date, order.date):
        raise HTTPException(400, "not_on_that_day")
    lines = []
    for kind, count in order.tickets.items():
        if kind not in a["tickets"]:
            raise HTTPException(400, "no_such_ticket")
        lines.append({"type": kind, "count": count, "price": a["tickets"][kind], "total": count * a["tickets"][kind]})
    count = sum(line["count"] for line in lines)
    left = a["capacity"] - seats_taken(db, event.id, [order.date])[order.date]
    if check_seats and count > left:
        raise HTTPException(409, "sold_out" if left <= 0 else "not_enough_seats")
    total = sum(line["total"] for line in lines)
    pay_now, later = split(total)
    return TicketQuote(lines=lines, count=count, time=a.get("time", "19:00"), total=total, pay_now=pay_now,
                       pay_at_door=later, seats_left=left)


@router.post("/events/quote", response_model=TicketQuote)
def quote(order: Tickets, db: Session = Depends(get_db)):
    return make_ticket_quote(db, order)


@router.post("/events/bookings", response_model=TicketBooking, status_code=201)
def book(request: TicketsRequest, db: Session = Depends(get_db), user: User | None = Depends(optional_user)):
    """Save a pending ticket request; it holds the seats. Demo only: nothing is charged."""
    # The price and the rules now; the seats again under the booking lock, after the "same order again" check, so a
    # retry of the last seats returns the first order (BE5-13) and two orders at once cannot both get them (BE5-01).
    result = make_ticket_quote(db, request, check_seats=False)
    details = {"tickets": request.tickets, "time": result.time, "count": result.count}

    def seats_still_there() -> None:
        make_ticket_quote(db, request)

    booking = create_booking(db, find_event(db, request.event_id), request.date, request.date + timedelta(days=1),
                             details, result.total, request, user, recheck=seats_still_there)
    return TicketBooking(**result.model_dump(), reference=booking.reference, status=booking.status)


# Organizers' own events (#/provider/events).


class EventIn(EventAttributes):
    title: _texts(80) = {}
    about: _texts(2000) = {}
    area: _texts(80) = {}  # the venue
    city: City

    _clean = field_validator("title", "about", "area")(_drop_empty)


add_provider_routes(router, service=SERVICE, path="events", id_prefix="event", body=EventIn,
                    attributes=EventAttributes, out=lambda db, row, draft=True: event_out(db, row),
                    default_title=lambda data, host: f"{host.name}", price=lambda data: data["tickets"].get("standard"))
