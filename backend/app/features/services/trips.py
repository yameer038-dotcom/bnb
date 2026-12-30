"""Book a trip: one plan for a city and dates, made of the other services.

GET /api/trip-plan gives, for the trip asked for, a few choices for each part: places
to stay, a car (self-drive, or with a driver), rides from and to the airport, and a
guide for a day. Every price is computed like the booking itself. Nothing is booked
here: the person picks one of each and sends each request on its own page, because
each part has its own host or provider who accepts it.
"""

from datetime import date, timedelta
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from ...auth import optional_user
from ...booking_rules import own_services
from ...clock import syria_today
from ...db import get_db
from ...models import Place, User
from ...schemas import City, PlaceOut
from . import cars as car_rental
from . import guides as tour_guides
from . import transport

router = APIRouter(prefix="/api")
CHOICES = 3


def plan_trip(db: Session, city: str, start: date, end: date, guests: int = 2, car: str = "", airport: str = "",
              guide: str = "", language: str = "", user_id: int | None = None) -> dict:
    """`user_id`: who the trip is for. Their own listings are left out: nobody can book those."""
    from ...main import with_totals

    if start < syria_today():
        raise HTTPException(400, "past_date")
    if end <= start or (end - start).days > 30:
        raise HTTPException(400, "bad_dates")
    plan: dict = {"city": city, "start": start, "end": end, "guests": guests, "nights": (end - start).days,
                  "car": car, "airport": airport, "guide": guide}

    own = own_services(db, user_id)

    def others(found: list) -> list[dict]:
        return [x.model_dump() for x in found if x.id not in own][:CHOICES]

    places = [p for p in db.scalars(select(Place).where(Place.status == "live", Place.city == city, Place.max_guests >= guests))
              if not user_id or p.owner_id != user_id]
    places = with_totals(db, places, {"check_in": start.isoformat(), "check_out": end.isoformat(), "guests": str(guests)})
    places.sort(key=lambda p: (-(getattr(p, "rating", None) or 0), p.stay_total))
    plan["stays"] = [PlaceOut.model_validate(p).model_dump() for p in places[:CHOICES]]

    # A car: self-drive cars can wait at the airport; with a driver, the driver meets you there.
    plan["cars"] = []
    if car in ("self", "driver"):
        delivery = f"airport_{airport}" if airport else ""
        found = car_rental.cars(city=city, start=start.isoformat(), end=end.isoformat(), category=None, seats=guests,
                                gearbox=None, with_driver="1" if car == "driver" else "", delivery=delivery, sort="total",
                                limit=0, db=db)  # totals include the driver and the airport delivery
        plan["cars"] = others(found)
        plan["car_delivery"] = delivery or "pickup"

    # Rides from and to the airport, unless a car already covers that.
    plan["arrival_rides"], plan["departure_rides"] = [], []
    if airport and not car:
        point = f"airport_{airport}"
        arrive = transport.drivers(start=point, end=city, passengers=guests, vehicle=None, city=None, limit=0, db=db)
        leave = transport.drivers(start=city, end=point, passengers=guests, vehicle=None, city=None, limit=0, db=db)
        plan["arrival_rides"] = others(arrive)
        plan["departure_rides"] = others(leave)

    # A guide on the first full day there (the arrival day for a one-night trip).
    plan["guides"] = []
    if guide in ("half", "full"):
        day = start + timedelta(days=1) if (end - start).days > 1 else start
        found = tour_guides.guides(city=city, day=day, language=language or None, specialty=None, people=guests,
                                   limit=0, db=db)
        plan["guide_day"] = day
        plan["guides"] = [{**g, "tour_price": g["price"] if guide == "full" else g["half_day_price"]} for g in others(found)]
    return plan


@router.get("/trip-plan")
def trip_plan(city: City, start: date, end: date, guests: int = 2, car: Literal["", "self", "driver"] = "",
              airport: Literal["", "damascus", "aleppo", "latakia"] = "", guide: Literal["", "half", "full"] = "",
              language: str = "", db: Session = Depends(get_db), user: User | None = Depends(optional_user)):
    guests = max(1, min(guests, 30))
    return plan_trip(db, city, start, end, guests, car, airport, guide, language, user.id if user else None)
