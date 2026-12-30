"""The trip coordinator: after one confirmation, the stay and every ride of a medical trip are requested.

It books what the trip request chose. When a host or driver says no (or a request is cancelled or runs out), it proposes
the next free one, shown with its price before anything is sent. Every booking goes through the same rules as by hand, and
each still waits for its own answer. Nothing here is medical: it is dates, places and cars.
"""

from datetime import date

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field, ValidationError
from sqlalchemy import select
from sqlalchemy.orm import Mapped, Session, mapped_column

from ..auth import require_user
from ..clock import syria_today
from ..db import Base, get_db
from ..models import BookingRecord, User
from ..schemas import BookingRequest, PayMethod
from .medical_trips import MedicalTrip, plan
from .services.models import ServiceBooking, ServiceListing
from .services.transport import RideRequest

router = APIRouter(prefix="/api/medical", tags=["trip coordinator"])
LIVE = ("pending", "accepted")


class MedicalBookingPart(Base):
    """One request the coordinator sent for one part of a trip; the newest row of a part is the current one."""

    __tablename__ = "medical_booking_parts"

    id: Mapped[int] = mapped_column(primary_key=True)
    trip_reference: Mapped[str] = mapped_column(index=True)
    part: Mapped[str]  # "stay", "arrival", "departure", "shuttle:2027-01-05:there" or ":back"
    listing_id: Mapped[str]
    booking_reference: Mapped[str]


def _wanted(trip: MedicalTrip) -> list[dict]:
    """What this trip needs: the stay and each ride, in the order they happen."""
    package = trip.package
    selected, city, airport = package.get("selected", {}), package.get("city"), package.get("airport")
    out = []
    if selected.get("stay_id"):
        out.append({"part": "stay", "choice": selected["stay_id"], "date": trip.start_date, "end": trip.end_date})
    if airport and selected.get("arrival_driver"):
        out.append({"part": "arrival", "choice": selected["arrival_driver"], "date": trip.start_date, "from": f"airport_{airport}", "to": city})
    if selected.get("shuttle_driver"):
        for row in package.get("schedule", []):
            if row["kind"] == "visit":
                day = date.fromisoformat(row["date"])
                out += [{"part": f"shuttle:{row['date']}:{way}", "choice": selected["shuttle_driver"], "date": day, "from": city, "to": city}
                        for way in ("there", "back")]
    if airport and selected.get("departure_driver"):
        out.append({"part": "departure", "choice": selected["departure_driver"], "date": trip.end_date, "from": city, "to": f"airport_{airport}"})
    return sorted(out, key=lambda p: (p["date"], p["part"] == "departure", p["part"]))


def _sent(db: Session, reference: str) -> dict[str, list[tuple[MedicalBookingPart, object]]]:
    """part -> [(row, booking or None)], oldest first."""
    out: dict[str, list] = {}
    for row in db.scalars(select(MedicalBookingPart).where(MedicalBookingPart.trip_reference == reference).order_by(MedicalBookingPart.id)):
        booking = db.get(BookingRecord, row.booking_reference) or db.get(ServiceBooking, row.booking_reference)
        out.setdefault(row.part, []).append((row, booking))
    return out


def _options(db: Session, trip: MedicalTrip, user: User) -> dict[str, list[dict]]:
    """Today's free choices for each kind of part, with prices: from the same planner as the trip page."""
    try:
        found = plan(db, trip.clinic_id, trip.procedure, trip.start_date, trip.guests, trip.package.get("airport", ""), user_id=user.id)
    except HTTPException:  # the clinic is gone or the date has passed: nothing new to propose
        return {"stay": [], "arrival": [], "departure": [], "shuttle": []}
    rides = lambda rows: [{"id": d["id"], "name": d["title"], "price": d["ride_price"]} for d in rows]  # noqa: E731
    return {"stay": [{"id": p["id"], "name": p["name"], "price": p["stay_total"]} for p in found["stays"]],
            "arrival": rides(found["arrival_rides"]), "departure": rides(found["departure_rides"]), "shuttle": rides(found["shuttle_rides"])}


def status(db: Session, trip: MedicalTrip, user: User) -> list[dict]:
    sent, today, out = _sent(db, trip.reference), syria_today(), []
    options = None
    for wanted in _wanted(trip):
        history = sent.get(wanted["part"], [])
        row, booking = history[-1] if history else (None, None)
        item = {"part": wanted["part"], "date": wanted["date"], "status": booking.status if booking else "none",
                "reference": booking.reference if booking else None, "price": booking.total if booking else None, "offer": None}
        listing_id = row.listing_id if row else None
        if (booking is None or booking.status not in LIVE) and wanted["date"] >= today:
            options = options or _options(db, trip, user)
            kind = wanted["part"].split(":")[0]
            tried = {r.listing_id for r, _ in history}
            free = [o for o in options[kind] if o["id"] not in tried]
            # what the person chose, if it can still be had and has not said no; else the next free one
            item["offer"] = next((o for o in free if o["id"] == wanted["choice"]), free[0] if free else None)
            listing_id = item["offer"]["id"] if item["offer"] else listing_id
        listing = db.get(ServiceListing, listing_id) if listing_id and wanted["part"] != "stay" else None
        if listing is not None:
            item["name"] = listing.title
        elif wanted["part"] == "stay" and listing_id:
            from ..models import Place

            place = db.get(Place, listing_id)
            item["name"] = place.name if place else {}
        out.append(item)
    return out


def _mine(db: Session, reference: str, user: User) -> MedicalTrip:
    trip = db.get(MedicalTrip, reference)
    if trip is None or trip.user_id != user.id:
        raise HTTPException(404, "request_not_found")
    return trip


@router.get("/trips/{reference}/bookings")
def bookings(reference: str, db: Session = Depends(get_db), user: User = Depends(require_user)):
    return status(db, _mine(db, reference, user), user)


class BookAll(BaseModel):
    pay_method: PayMethod
    transaction_number: str = Field("", max_length=40)
    parts: dict[str, str] = Field(max_length=40)  # part -> the listing the person saw and agreed to
    arrival_time: str = "12:00"
    departure_time: str = "12:00"
    clinic_time: str = "09:00"  # leaving for the clinic
    back_time: str = "13:00"


@router.post("/trips/{reference}/bookings")
def book_all(reference: str, body: BookAll, db: Session = Depends(get_db), user: User = Depends(require_user)):
    """Send every part the person agreed to. One that fails is reported; the others are still sent."""
    from ..main import book as book_stay  # here: main imports the features
    from .services.transport import book as book_ride

    trip = _mine(db, reference, user)
    if trip.status not in ("requested", "confirmed") or trip.end_date < syria_today():
        raise HTTPException(409, "trip_closed")
    offers = {item["part"]: item["offer"]["id"] for item in status(db, trip, user) if item["offer"]}
    if any(offers.get(part) != listing for part, listing in body.parts.items()):
        raise HTTPException(409, "offer_changed")  # look again before agreeing
    pay = {"pay_method": body.pay_method, "transaction_number": body.transaction_number}
    failed = []
    for wanted in _wanted(trip):
        part = wanted["part"]
        if part not in body.parts:
            continue
        listing = body.parts[part]
        try:
            if part == "stay":
                made = book_stay(BookingRequest(place_id=listing, check_in=wanted["date"], check_out=wanted["end"], guests=trip.guests, **pay), db, user)
            else:
                when = (body.arrival_time if part == "arrival" else body.departure_time if part == "departure"
                        else body.back_time if part.endswith("back") else body.clinic_time)
                made = book_ride(RideRequest(driver_id=listing, date=wanted["date"], time=when, start=wanted["from"], end=wanted["to"],
                                             passengers=trip.guests, **pay), db, user)
        except HTTPException as error:
            db.rollback()
            failed.append({"part": part, "error": error.detail})
            if error.detail in ("need_transaction", "too_many_requests", "sign_in"):
                break  # the rest would fail the same way
            continue
        except ValidationError:
            failed.append({"part": part, "error": "invalid"})
            continue
        db.add(MedicalBookingPart(trip_reference=reference, part=part, listing_id=listing, booking_reference=made.reference))
        db.commit()
    return {"parts": status(db, trip, user), "failed": failed}


def forget(db: Session, trips) -> None:
    """Account deletion."""
    from sqlalchemy import delete

    db.execute(delete(MedicalBookingPart).where(MedicalBookingPart.trip_reference.in_(trips)))

