"""Admin dashboard: overview counts, listings (suspend and restore), bookings and wallet payments."""

from datetime import date, datetime, timezone

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from ..limits import MAX_ROWS
from ..auth import require_admin
from ..data import WALLETS
from ..db import get_db
from ..host import is_complete
from ..models import BookingRecord, Place, User
from ..requests import payment_status
from .messages import UtcDatetime
from .services.models import ServiceBooking, ServiceListing
from .verification import Verification

router = APIRouter(prefix="/api/admin", dependencies=[Depends(require_admin)])


def _counts(db: Session, column) -> dict[str, int]:
    return {key or "": n for key, n in db.execute(select(column, func.count()).group_by(column)).all()}


@router.get("/overview")
def overview(db: Session = Depends(get_db)):
    from .reports import Report

    awaiting = sum(
        db.scalar(
            select(func.count()).where(
                model.pay_method.in_(WALLETS),
                model.status == "pending",
                or_(model.payment_status.is_(None), model.payment_status == "unpaid"),
            )
        )
        for model in (BookingRecord, ServiceBooking)  # stays and services (cars, rides, tours, tickets)
    )
    return {
        "users": _counts(db, User.role),
        "places": _counts(db, Place.status),
        "bookings": _counts(db, BookingRecord.status),
        "payments_to_check": awaiting,
        "open_reports": db.scalar(select(func.count()).where(Report.status == "open")),
        "verifications_waiting": db.scalar(select(func.count()).select_from(Verification).where(Verification.status == "waiting")),
    }


class AdminPlace(BaseModel):
    id: str
    name: dict[str, str]
    city: str
    type: str
    price: int | None
    status: str
    owner_email: str | None


def place_out(place: Place, owner: User | None) -> AdminPlace:
    return AdminPlace(id=place.id, name=place.name, city=place.city, type=place.type, price=place.price,
                      status=place.status, owner_email=owner.email if owner else None)


@router.get("/places", response_model=list[AdminPlace])
def places(q: str = "", status: str = "", db: Session = Depends(get_db)):
    query = select(Place, User).outerjoin(User, Place.owner_id == User.id).order_by(Place.position)
    if status:
        query = query.where(Place.status == status)
    rows = db.execute(query).all()
    words = q.strip().lower()
    if words:
        # Names are JSON per language, so match in Python; the demo has a few hundred places.
        def text(place: Place, owner: User | None) -> str:
            return " ".join([place.id, place.city, place.type, owner.email if owner else "", *place.name.values()]).lower()
        rows = [row for row in rows if words in text(*row)]
    return [place_out(*row) for row in rows[:200]]


def set_suspended(db: Session, place_id: str, suspended: bool) -> Place:
    place = db.get(Place, place_id)
    if place is None:
        raise HTTPException(404, "place_not_found")
    if suspended:
        place.status = "suspended"
    elif place.status == "suspended":
        from .verification import is_verified

        owner = db.get(User, place.owner_id) if place.owner_id else None
        # Back to live only if it could be published today: complete, phone checked and the tick held.
        ok = is_complete(place) and owner is not None and owner.phone_verified and is_verified(db, owner.id)
        # An example home without an owner has nobody to publish it again: it goes straight back (BE4-23).
        place.status = "live" if ok or (owner is None and is_complete(place)) else "draft"
    return place


@router.post("/places/{place_id}/suspend", response_model=AdminPlace)
def suspend(place_id: str, db: Session = Depends(get_db)):
    place = set_suspended(db, place_id, True)
    db.commit()
    return place_out(place, db.get(User, place.owner_id) if place.owner_id else None)


@router.post("/places/{place_id}/restore", response_model=AdminPlace)
def restore(place_id: str, db: Session = Depends(get_db)):
    place = set_suspended(db, place_id, False)
    db.commit()
    return place_out(place, db.get(User, place.owner_id) if place.owner_id else None)


class AdminListing(BaseModel):
    id: str
    service: str
    name: dict[str, str]
    city: str | None
    status: str
    owner_email: str | None


def listing_out(row, owner: User | None) -> AdminListing:
    return AdminListing(id=row.id, service=row.service, name=row.title or {}, city=row.city, status=row.status,
                        owner_email=owner.email if owner else None)


@router.get("/listings", response_model=list[AdminListing])
def listings(q: str = "", status: str = "", service: str = "", db: Session = Depends(get_db)):
    """Cars, drivers, guides and events, for hiding what is unsafe or fake (PROD-05)."""
    query = select(ServiceListing, User).outerjoin(User, ServiceListing.owner_id == User.id).order_by(ServiceListing.position)
    if status:
        query = query.where(ServiceListing.status == status)
    if service:
        query = query.where(ServiceListing.service == service)
    rows = db.execute(query.limit(MAX_ROWS)).all()
    words = q.strip().lower()
    if words:
        rows = [r for r in rows if words in " ".join([r[0].id, r[0].service, r[0].city or "", r[1].email if r[1] else "", *(r[0].title or {}).values()]).lower()]
    return [listing_out(*row) for row in rows[:200]]


def set_listing_suspended(db: Session, listing_id: str, suspended: bool) -> ServiceListing:
    row = db.get(ServiceListing, listing_id)
    if row is None:
        raise HTTPException(404, "listing_not_found")
    if suspended:
        row.status = "suspended"
    elif row.status == "suspended":
        # The host publishes it again, which repeats every publishing check; an example with no owner goes straight back (BE4-23).
        row.status = "live" if row.owner_id is None else "draft"
    return row


@router.post("/listings/{listing_id}/suspend", response_model=AdminListing)
def suspend_listing(listing_id: str, db: Session = Depends(get_db)):
    row = set_listing_suspended(db, listing_id, True)
    db.commit()
    return listing_out(row, db.get(User, row.owner_id) if row.owner_id else None)


@router.post("/listings/{listing_id}/restore", response_model=AdminListing)
def restore_listing(listing_id: str, db: Session = Depends(get_db)):
    row = set_listing_suspended(db, listing_id, False)
    db.commit()
    return listing_out(row, db.get(User, row.owner_id) if row.owner_id else None)


class AdminBooking(BaseModel):
    reference: str
    place_id: str
    place_name: dict[str, str]
    check_in: date
    check_out: date
    guests: int
    total: float
    pay_now: float
    pay_method: str
    transaction_number: str
    payment_status: str
    status: str
    guest_email: str | None
    created_at: UtcDatetime
    cancelled_by: str | None
    fee_refundable: bool | None


def booking_out(booking: BookingRecord, place: Place, guest: User | None) -> AdminBooking:
    return AdminBooking(
        reference=booking.reference, place_id=place.id, place_name=place.name,
        check_in=booking.check_in, check_out=booking.check_out, guests=booking.guests,
        total=booking.total, pay_now=booking.pay_now, pay_method=booking.pay_method,
        transaction_number=booking.transaction_number, payment_status=payment_status(booking),
        status=booking.status, guest_email=guest.email if guest else None, created_at=booking.created_at,
        cancelled_by=booking.cancelled_by, fee_refundable=booking.fee_refundable,
    )


@router.get("/bookings", response_model=list[AdminBooking])
def bookings(status: str = "", payment: str = "", pay_method: str = "", q: str = "", db: Session = Depends(get_db)):
    """Filters: status, payment (unpaid, confirmed, rejected, card), pay_method ("wallet" for all wallets), q (reference or place id)."""
    query = (
        select(BookingRecord, Place, User)
        .join(Place, BookingRecord.place_id == Place.id)
        .outerjoin(User, BookingRecord.guest_id == User.id)
        .order_by(BookingRecord.created_at.desc())
    )
    if status:
        query = query.where(BookingRecord.status == status)
    if pay_method == "wallet":
        query = query.where(BookingRecord.pay_method.in_(WALLETS))
    elif pay_method:
        query = query.where(BookingRecord.pay_method == pay_method)
    if q.strip():
        needle = "%" + q.strip().replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_") + "%"
        query = query.where(or_(BookingRecord.reference.ilike(needle, escape="\\"), BookingRecord.place_id.ilike(needle, escape="\\")))
    if payment == "card":
        query = query.where(BookingRecord.pay_method == "card")
    elif payment == "unpaid":
        query = query.where(BookingRecord.pay_method != "card",
                            or_(BookingRecord.payment_status.is_(None), BookingRecord.payment_status == "unpaid"))
    elif payment:
        query = query.where(BookingRecord.pay_method != "card", BookingRecord.payment_status == payment)
    return [booking_out(*row) for row in db.execute(query.limit(MAX_ROWS)).all()]


class PaymentDecision(BaseModel):
    status: str


@router.post("/bookings/{reference}/payment", response_model=AdminBooking)
def decide_payment(reference: str, body: PaymentDecision, db: Session = Depends(get_db)):
    if body.status not in ("confirmed", "rejected"):
        raise HTTPException(400, "bad_payment_status")
    booking = db.get(BookingRecord, reference)
    if booking is None:
        raise HTTPException(404, "request_not_found")
    if booking.pay_method not in WALLETS:
        raise HTTPException(400, "not_wallet")
    if booking.status != "pending":
        raise HTTPException(409, "not_pending")
    booking.payment_status = body.status
    booking.payment_checked_at = datetime.now(timezone.utc)  # the host's 48 hours start now (BE5-02)
    db.commit()
    guest = db.get(User, booking.guest_id) if booking.guest_id else None
    return booking_out(booking, db.get(Place, booking.place_id), guest)
