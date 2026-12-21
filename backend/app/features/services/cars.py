"""Car rental: search, car pages, quotes and booking requests, and providers' cars.

Prices per day in US dollars. The total of a rental is days x price, plus a driver
per day when one is wanted, plus a delivery fee (to an airport or to the guest's
booked stay). The deposit is cash at pick-up: shown, never charged.
"""

import secrets
from datetime import date
from typing import Annotated, Literal

from fastapi import APIRouter, Depends, HTTPException, Query, Response
from pydantic import BaseModel, ConfigDict, Field, StringConstraints, field_validator
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from ...booking_rules import refuse_too_far
from ...limits import MAX_ROWS
from ...clock import syria_today
from ...auth import optional_user, require_host, require_user
from ...db import get_db
from ...locations import approx_location
from ...models import BookingRecord, Place, User
from ...schemas import City, _drop_empty, _texts
from .bookings import PayDetails, create_booking, is_listing_taken, split
from .models import ServiceListing
from .registry import register_attributes, validate_attributes

SERVICE = "car_rental"
MAX_DAYS = 60
LANGS = ("en", "ar", "fr", "de")

Category = Literal["small", "family", "suv", "van", "luxury"]
Gearbox = Literal["manual", "automatic"]
Fuel = Literal["petrol", "diesel", "hybrid"]
Airport = Literal["damascus", "aleppo", "latakia"]
DriverLanguage = Literal["ar", "en", "fr", "de", "ru", "tr", "ku"]
Delivery = Literal["pickup", "airport_damascus", "airport_aleppo", "airport_latakia", "stay"]
Name = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=40)]
Fee = Annotated[int, Field(ge=0, le=500)]

router = APIRouter(prefix="/api")


class CarAttributes(BaseModel):
    """What a car listing keeps in `attributes`."""

    model_config = ConfigDict(extra="forbid")

    make: Name
    model: Name
    category: Category
    seats: int = Field(ge=2, le=15)
    gearbox: Gearbox
    fuel: Fuel
    ac: bool = True
    year: int = Field(ge=1980, le=2030)
    driver_price: int | None = Field(None, ge=1, le=500)  # per day; None: no driver offered
    driver_languages: list[DriverLanguage] = []
    deposit: int | None = Field(None, ge=0, le=10_000)  # cash at pick-up, not charged
    airport_fees: dict[Airport, Fee] = {}  # airports the car is delivered to, and the fee
    stay_fee: Fee | None = None  # delivery to the guest's booked stay in the same city; None: not offered

    _unique = field_validator("driver_languages")(lambda value: list(dict.fromkeys(value)))


register_attributes(SERVICE, CarAttributes)


class CarIn(CarAttributes):
    """What a provider sends to add or change a car."""

    title: _texts(80) = {}
    about: _texts(2000) = {}
    area: _texts(80) = {}
    city: City
    price: int = Field(ge=1, le=10_000)

    _clean = field_validator("title", "about", "area")(_drop_empty)


class CarOut(BaseModel):
    id: str
    service: str
    title: dict[str, str]
    about: dict[str, str]
    area: dict[str, str]
    city: str | None
    price: int | None
    provider_name: str | None
    verified: bool = False  # the provider has the verified tick
    status: str
    lat: float | None
    lng: float | None
    photos: list[str]
    make: str
    model: str
    category: str
    seats: int
    gearbox: str
    fuel: str
    ac: bool
    year: int
    driver_price: int | None
    driver_languages: list[str]
    deposit: int | None
    airport_fees: dict[str, int]
    stay_fee: int | None
    # Only with dates: the whole rental, priced like a booking.
    rental_days: int | None = None
    rental_total: float | None = None


def car_out(db: Session, car: ServiceListing, days: int | None = None, total: float | None = None) -> CarOut:
    owner = db.get(User, car.owner_id) if car.owner_id else None
    return CarOut(
        id=car.id, service=car.service, title=car.title, about=car.about or {}, area=car.area or {}, city=car.city,
        price=car.price, provider_name=car.provider_name or (owner.name if owner else None), status=car.status, verified=_verified(db, car.owner_id),
        lat=car.lat, lng=car.lng, photos=[f"/uploads/{name}" for name in car.photos or []],
        **CarAttributes.model_validate(car.attributes).model_dump(),
        rental_days=days, rental_total=total,
    )


def find_car(db: Session, car_id: str) -> ServiceListing:
    car = db.get(ServiceListing, car_id)
    if car is None or car.service != SERVICE or car.status != "live":
        raise HTTPException(404, "car_not_found")
    return car


def rental_days(start: date, end: date) -> int:
    if start < syria_today():
        raise HTTPException(400, "past_date")
    if end <= start:
        raise HTTPException(400, "bad_dates")
    days = (end - start).days
    if days > MAX_DAYS:
        raise HTTPException(400, "too_long")
    return days


def delivery_fee(attributes: dict, delivery: str) -> int:
    if delivery == "pickup":
        return 0
    if delivery == "stay":
        fee = attributes.get("stay_fee")
    else:
        fee = (attributes.get("airport_fees") or {}).get(delivery.removeprefix("airport_"))
    if fee is None:
        raise HTTPException(400, "no_delivery")
    return fee


def price_rental(car: ServiceListing, days: int, with_driver: bool, delivery: str) -> dict:
    attributes = car.attributes
    driver_price = attributes.get("driver_price")
    if with_driver and not driver_price:
        raise HTTPException(400, "no_driver")
    car_total = days * car.price
    driver_total = days * driver_price if with_driver else 0
    fee = delivery_fee(attributes, delivery)
    return {"days": days, "price": car.price, "car_total": car_total, "with_driver": with_driver,
            "driver_price": driver_price if with_driver else None, "driver_total": driver_total,
            "delivery": delivery, "delivery_fee": fee, "total": car_total + driver_total + fee}


# Search and car pages


def _matches(attributes: dict, category, seats, gearbox, with_driver, delivery) -> bool:
    if category and attributes["category"] != category:
        return False
    if seats and attributes["seats"] < seats:
        return False
    if gearbox and attributes["gearbox"] != gearbox:
        return False
    if with_driver == "1" and not attributes.get("driver_price"):
        return False
    airports = attributes.get("airport_fees") or {}
    if delivery == "airport":
        return bool(airports)
    if delivery.startswith("airport_"):
        return delivery.removeprefix("airport_") in airports
    if delivery == "stay":
        return attributes.get("stay_fee") is not None
    return True


@router.get("/cars", response_model=list[CarOut])
def cars(
    city: City | None = None,
    start: str = "",
    end: str = "",
    category: Category | None = None,
    seats: int | None = None,
    gearbox: Gearbox | None = None,
    with_driver: Literal["", "0", "1"] = "",
    delivery: Literal["", "pickup", "airport", "airport_damascus", "airport_aleppo", "airport_latakia", "stay"] = "",
    sort: Literal["", "total"] = "",
    limit: int = Query(0, ge=0, le=100),
    db: Session = Depends(get_db),
):
    """Live cars. With both dates, each has the rental total and booked cars are left out."""
    query = select(ServiceListing).where(ServiceListing.service == SERVICE, ServiceListing.status == "live")
    if city:
        query = query.where(ServiceListing.city == city)
    found = [c for c in db.scalars(query.order_by(ServiceListing.position, ServiceListing.created_at))
             if _matches(c.attributes, category, seats, gearbox, with_driver, delivery)]
    if not (start and end):
        results = [car_out(db, c) for c in found]
    else:
        try:
            first, last = date.fromisoformat(start), date.fromisoformat(end)
        except ValueError:
            raise HTTPException(400, "bad_dates")
        days = rental_days(first, last)
        refuse_too_far(first)
        # Fees for the chosen delivery, when it names one place.
        fee_for = delivery if delivery in ("stay", "airport_damascus", "airport_aleppo", "airport_latakia") else "pickup"
        results = []
        for car in found:
            if is_listing_taken(db, car.id, first, last):
                continue
            priced = price_rental(car, days, with_driver == "1", fee_for)
            results.append(car_out(db, car, days, priced["total"]))
        if sort == "total":
            results.sort(key=lambda c: c.rental_total)
    if sort == "total" and not (start and end):
        results.sort(key=lambda c: c.price)
    return results[:limit] if limit else results


class MyStay(BaseModel):
    reference: str
    place_id: str
    place_name: dict[str, str]
    area: dict[str, str]
    city: str
    check_in: date
    check_out: date
    status: str


@router.get("/cars/my-stays", response_model=list[MyStay])
def my_stays(start: date | None = None, end: date | None = None, db: Session = Depends(get_db), user: User = Depends(require_user)):
    """The user's upcoming pending or accepted stays (overlapping the rental, with dates): a car can be delivered there."""
    query = (select(BookingRecord, Place).join(Place, BookingRecord.place_id == Place.id)
             .where(BookingRecord.guest_id == user.id, BookingRecord.status.in_(("pending", "accepted")),
                    BookingRecord.check_out >= syria_today())
             .order_by(BookingRecord.check_in))
    if start and end:
        query = query.where(BookingRecord.check_in < end, BookingRecord.check_out > start)
    return [MyStay(reference=b.reference, place_id=p.id, place_name=p.name, area=p.where, city=p.city,
                   check_in=b.check_in, check_out=b.check_out, status=b.status)
            for b, p in db.execute(query.limit(MAX_ROWS)).all()]


@router.get("/cars/{car_id}", response_model=CarOut)
def car(car_id: str, db: Session = Depends(get_db)):
    return car_out(db, find_car(db, car_id))


# Quotes and booking requests


class Rental(BaseModel):
    car_id: str
    start: date
    end: date
    with_driver: bool = False
    delivery: Delivery = "pickup"
    stay_reference: str | None = Field(None, max_length=32)  # for delivery to the guest's stay


class RentalRequest(Rental, PayDetails):
    pass


class CarQuote(BaseModel):
    days: int
    price: int
    car_total: float
    with_driver: bool
    driver_price: int | None
    driver_total: float
    delivery: str
    delivery_fee: float
    total: float
    pay_now: float
    pay_on_pickup: float
    deposit: int | None
    # For delivery to a stay: that stay's area and city, which the provider sees.
    delivery_address: dict | None = None
    stay_reference: str | None = None


class CarBooking(CarQuote):
    reference: str
    status: str
    demo: bool = True


def stay_address(db: Session, user: User | None, car: ServiceListing, rental: Rental) -> dict:
    """Delivery to a stay: only to the guest's own pending or accepted stay, in the car's city, overlapping the rental."""
    if user is None:
        raise HTTPException(401, "sign_in")
    if not rental.stay_reference:
        raise HTTPException(400, "need_stay")
    stay = db.get(BookingRecord, rental.stay_reference)
    if stay is None:
        raise HTTPException(404, "request_not_found")
    if stay.guest_id != user.id:
        raise HTTPException(403, "not_yours")
    if stay.status not in ("pending", "accepted"):
        raise HTTPException(400, "stay_not_active")
    if not (stay.check_in < rental.end and stay.check_out > rental.start):
        raise HTTPException(400, "stay_not_overlapping")
    place = db.get(Place, stay.place_id)
    if place.city != car.city:
        raise HTTPException(400, "stay_other_city")
    return {"area": place.where, "city": place.city, "place_name": place.name}


def make_car_quote(db: Session, rental: Rental, user: User | None) -> CarQuote:
    """Prices are always computed here, never taken from the browser."""
    car = find_car(db, rental.car_id)
    refuse_too_far(rental.start)
    days = rental_days(rental.start, rental.end)
    priced = price_rental(car, days, rental.with_driver, rental.delivery)
    address = stay_address(db, user, car, rental) if rental.delivery == "stay" else None
    if is_listing_taken(db, car.id, rental.start, rental.end):
        raise HTTPException(409, "dates_taken")
    pay_now, later = split(priced["total"])
    return CarQuote(**priced, pay_now=pay_now, pay_on_pickup=later, deposit=car.attributes.get("deposit"),
                    delivery_address=address, stay_reference=rental.stay_reference if address else None)


@router.post("/cars/quote", response_model=CarQuote)
def quote(rental: Rental, db: Session = Depends(get_db), user: User | None = Depends(optional_user)):
    return make_car_quote(db, rental, user)


@router.post("/cars/bookings", response_model=CarBooking, status_code=201)
def book(request: RentalRequest, db: Session = Depends(get_db), user: User | None = Depends(optional_user)):
    """Save a pending request. Demo only: nothing is charged."""
    result = make_car_quote(db, request, user)
    car = find_car(db, request.car_id)
    details = result.model_dump(exclude={"total", "pay_now", "pay_on_pickup"})
    booking = create_booking(db, car, request.start, request.end, details, result.total, request, user)
    return CarBooking(**result.model_dump(), reference=booking.reference, status=booking.status)


# Providers: any host can add cars.


def own_car(db: Session, car_id: str, host: User) -> ServiceListing:
    car = db.get(ServiceListing, car_id)
    if car is None or car.service != SERVICE:
        raise HTTPException(404, "car_not_found")
    if car.owner_id != host.id:
        raise HTTPException(403, "not_yours")
    return car


def _apply(car: ServiceListing, body: CarIn) -> None:
    data = body.model_dump()
    attributes = {key: data[key] for key in CarAttributes.model_fields}
    car.attributes = validate_attributes(SERVICE, attributes)
    name = f"{attributes['make']} {attributes['model']}"
    car.title = data["title"] or {lang: name for lang in LANGS}
    car.about, car.area, car.city, car.price = data["about"], data["area"], data["city"], data["price"]
    car.lat, car.lng = approx_location(car.id, car.city, car.area)


def is_complete(car: ServiceListing) -> bool:
    return bool(car.price and car.city and car.attributes.get("make") and car.attributes.get("model"))


@router.get("/provider/cars", response_model=list[CarOut])
def my_cars(db: Session = Depends(get_db), host: User = Depends(require_host)):
    query = select(ServiceListing).where(ServiceListing.service == SERVICE, ServiceListing.owner_id == host.id)
    return [car_out(db, c) for c in db.scalars(query.order_by(ServiceListing.created_at).limit(MAX_ROWS))]


@router.post("/provider/cars", response_model=CarOut, status_code=201)
def add_car(body: CarIn, db: Session = Depends(get_db), host: User = Depends(require_host)):
    position = (db.scalar(select(func.max(ServiceListing.position))) or 0) + 1
    car = ServiceListing(id=f"car-{secrets.token_hex(6)}", service=SERVICE, owner_id=host.id, status="draft", position=position)
    _apply(car, body)
    db.add(car)
    db.commit()
    return car_out(db, car)


@router.get("/provider/cars/{car_id}", response_model=CarOut)
def get_my_car(car_id: str, db: Session = Depends(get_db), host: User = Depends(require_host)):
    return car_out(db, own_car(db, car_id, host))


@router.patch("/provider/cars/{car_id}", response_model=CarOut)
def edit_car(car_id: str, body: CarIn, db: Session = Depends(get_db), host: User = Depends(require_host)):
    car = own_car(db, car_id, host)
    _apply(car, body)
    db.commit()
    return car_out(db, car)


@router.post("/provider/cars/{car_id}/publish", response_model=CarOut)
def publish_car(car_id: str, db: Session = Depends(get_db), host: User = Depends(require_host)):
    car = own_car(db, car_id, host)
    if car.status == "suspended":
        raise HTTPException(403, "suspended")
    if not is_complete(car):
        raise HTTPException(400, "incomplete")
    if not host.phone_verified:
        raise HTTPException(400, "phone_not_verified")
    from ..verification import require_verified

    require_verified(db, host, "car")
    car.status = "live"
    db.commit()
    return car_out(db, car)


@router.post("/provider/cars/{car_id}/unpublish", response_model=CarOut)
def unpublish_car(car_id: str, db: Session = Depends(get_db), host: User = Depends(require_host)):
    car = own_car(db, car_id, host)
    if car.status == "live":
        car.status = "draft"
        db.commit()
    return car_out(db, car)


@router.delete("/provider/cars/{car_id}", status_code=204)
def delete_car(car_id: str, db: Session = Depends(get_db), host: User = Depends(require_host)):
    from .models import ServiceBooking

    car = own_car(db, car_id, host)
    if db.scalar(select(func.count()).where(ServiceBooking.listing_id == car.id)):
        raise HTTPException(409, "has_bookings")
    from sqlalchemy import delete as sql_delete

    from ..reports import Report

    db.execute(sql_delete(Report).where(Report.place_id == car.id))  # its reports go with it (BE5-14)
    db.delete(car)
    db.commit()
    return Response(status_code=204)


def _verified(db, owner_id) -> bool:
    from ..verification import is_verified

    return is_verified(db, owner_id)
