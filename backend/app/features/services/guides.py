"""Tourist guides: a local guide for half a day or a whole day, for a group.

A guide lives in one city and may also guide in others. Prices are per group in US
dollars: `price` for a full day, `half_day_price` for half a day. One tour a day: an
accepted booking holds the guide's date. 10% online, the rest in cash to the guide.
"""

from datetime import date, timedelta
from typing import Annotated, Literal

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, ConfigDict, Field, field_validator
from sqlalchemy import select
from sqlalchemy.orm import Session

from ...booking_rules import refuse_too_far
from ...clock import syria_today
from ...auth import optional_user
from ...db import get_db
from ...models import User
from ...schemas import City, _drop_empty, _texts
from .bookings import PayDetails, create_booking, is_listing_taken, split
from .cars import DriverLanguage
from .models import ServiceListing
from .provider import add_provider_routes
from .registry import register_attributes

SERVICE = "guides"
Specialty = Literal["old_cities", "castles", "ruins", "museums", "food", "nature", "faith"]
Length = Literal["half", "full"]
Fee = Annotated[int, Field(ge=1, le=1000)]

router = APIRouter(prefix="/api")


class GuideAttributes(BaseModel):
    """What a guide's listing keeps in `attributes`."""

    model_config = ConfigDict(extra="forbid")

    languages: list[DriverLanguage] = Field(min_length=1)
    specialties: list[Specialty] = []
    cities: list[City] = []  # where they guide besides their own city
    half_day_price: Fee
    max_group: int = Field(ge=1, le=60)
    licensed: bool = False  # holds a guide licence
    years: int = Field(0, ge=0, le=60)  # years guiding

    _unique = field_validator("languages", "specialties", "cities")(lambda value: list(dict.fromkeys(value)))


register_attributes(SERVICE, GuideAttributes)


class GuideOut(BaseModel):
    id: str
    service: str
    title: dict[str, str]
    about: dict[str, str]
    area: dict[str, str]
    city: str | None
    price: int | None  # a full day
    provider_name: str | None
    verified: bool = False  # the provider has the verified tick
    status: str
    languages: list[str]
    specialties: list[str]
    cities: list[str]
    half_day_price: int
    max_group: int
    licensed: bool
    years: int


def guide_out(db: Session, guide: ServiceListing) -> GuideOut:
    owner = db.get(User, guide.owner_id) if guide.owner_id else None
    return GuideOut(
        id=guide.id, service=guide.service, title=guide.title, about=guide.about or {}, area=guide.area or {},
        city=guide.city, price=guide.price, provider_name=guide.provider_name or (owner.name if owner else None),
        status=guide.status, verified=_verified(db, guide.owner_id),
        **GuideAttributes.model_validate(guide.attributes).model_dump(),
    )


def guide_cities(guide: ServiceListing) -> list[str]:
    return [guide.city, *[c for c in guide.attributes.get("cities") or [] if c != guide.city]]


def find_guide(db: Session, guide_id: str) -> ServiceListing:
    guide = db.get(ServiceListing, guide_id)
    if guide is None or guide.service != SERVICE or guide.status != "live":
        raise HTTPException(404, "guide_not_found")
    return guide


def busy(db: Session, guide: ServiceListing, day: date) -> bool:
    return is_listing_taken(db, guide.id, day, day + timedelta(days=1))


@router.get("/guides", response_model=list[GuideOut])
def guides(city: City | None = None, day: date | None = None, language: DriverLanguage | None = None,
           specialty: Specialty | None = None, people: int = 0, limit: int = Query(0, ge=0, le=100), db: Session = Depends(get_db)):
    """Live guides. A city finds those who guide there; with a day, guides already booked that day are left out."""
    if day:
        refuse_too_far(day)  # the same furthest date as a quote (BE5-11)
    query = select(ServiceListing).where(ServiceListing.service == SERVICE, ServiceListing.status == "live")
    results = []
    for guide in db.scalars(query.order_by(ServiceListing.position, ServiceListing.created_at)):
        a = guide.attributes
        if city and city not in guide_cities(guide):
            continue
        if language and language not in a["languages"] or specialty and specialty not in a["specialties"]:
            continue
        if people and a["max_group"] < people or day and busy(db, guide, day):
            continue
        results.append(guide_out(db, guide))
    # Guides who live in the city first, then those who travel there.
    results.sort(key=lambda g: (g.city != city if city else False))
    return results[:limit] if limit else results


@router.get("/guides/{guide_id}", response_model=GuideOut)
def guide(guide_id: str, db: Session = Depends(get_db)):
    return guide_out(db, find_guide(db, guide_id))


class Tour(BaseModel):
    guide_id: str
    date: date
    length: Length = "full"
    people: int = Field(1, ge=1, le=60)
    city: City | None = None  # the guide's own city when left out
    meeting: str = Field("", max_length=160)  # where to meet, for example the hotel


class TourRequest(Tour, PayDetails):
    pass


class TourQuote(BaseModel):
    length: str
    city: str
    total: float
    pay_now: float
    pay_on_tour: float


class TourBooking(TourQuote):
    reference: str
    status: str
    demo: bool = True


def make_tour_quote(db: Session, tour: Tour) -> TourQuote:
    guide = find_guide(db, tour.guide_id)
    if tour.date < syria_today():
        raise HTTPException(400, "past_date")
    refuse_too_far(tour.date)
    city = tour.city or guide.city
    if city not in guide_cities(guide):
        raise HTTPException(400, "not_in_city")
    if tour.people > guide.attributes["max_group"]:
        raise HTTPException(400, "group_too_big")
    if busy(db, guide, tour.date):
        raise HTTPException(409, "guide_busy")
    total = guide.price if tour.length == "full" else guide.attributes["half_day_price"]
    pay_now, later = split(total)
    return TourQuote(length=tour.length, city=city, total=total, pay_now=pay_now, pay_on_tour=later)


@router.post("/guides/quote", response_model=TourQuote)
def quote(tour: Tour, db: Session = Depends(get_db)):
    return make_tour_quote(db, tour)


@router.post("/guides/bookings", response_model=TourBooking, status_code=201)
def book(request: TourRequest, db: Session = Depends(get_db), user: User | None = Depends(optional_user)):
    """Save a pending tour request. Demo only: nothing is charged."""
    result = make_tour_quote(db, request)
    details = {**request.model_dump(include={"length", "people", "meeting"}), "city": result.city}
    booking = create_booking(db, find_guide(db, request.guide_id), request.date, request.date + timedelta(days=1),
                             details, result.total, request, user)
    return TourBooking(**result.model_dump(), reference=booking.reference, status=booking.status)


# Guides' own listings (#/provider/guides): any host can offer tours.


class GuideIn(GuideAttributes):
    title: _texts(80) = {}  # the guide's name as shown
    about: _texts(2000) = {}
    area: _texts(80) = {}
    city: City
    price: Fee  # a full day, per group

    _clean = field_validator("title", "about", "area")(_drop_empty)


add_provider_routes(router, service=SERVICE, path="guides", id_prefix="guide", body=GuideIn,
                    attributes=GuideAttributes, out=lambda db, row, draft=True: guide_out(db, row),
                    default_title=lambda data, host: host.name, price=lambda data: data["price"])


def _verified(db, owner_id) -> bool:
    from ..verification import is_verified

    return is_verified(db, owner_id)
