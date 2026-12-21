"""Booking requests: hosts answer them, guests follow them."""

from datetime import date

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.orm import Session

from .limits import MAX_ROWS
from .auth import require_host, require_user
from .booking_rules import guest_fee_refundable
from .expiry import expire_stale
from .availability import accept_lock, is_taken, lock_place
from .db import get_db
from .models import BookingRecord, Place, User
from .features.messages import UtcDatetime

router = APIRouter(prefix="/api")


class RequestOut(BaseModel):
    reference: str
    place_id: str
    place_name: dict[str, str]
    city: str | None = None
    check_in: date
    check_out: date
    guests: int
    total: float
    pay_now: float
    pay_method: str
    status: str
    guest_name: str | None
    payment_status: str = "unpaid"
    cancelled_by: str | None = None
    fee_refundable: bool | None = None  # of a cancelled booking
    refundable_now: bool = False  # would cancelling this booking now return the fee (the home's rule)
    kind: str = "night"  # "day" for day use: check_in is the date
    for_name: str | None = None  # booked for someone else
    for_phone: str | None = None
    created_at: UtcDatetime | None = None  # when the request was sent: hosts are asked to answer within a day


def _out(booking: BookingRecord, place: Place, guest: User | None) -> RequestOut:
    return RequestOut(
        reference=booking.reference,
        place_id=place.id,
        place_name=place.name,
        city=place.city,
        check_in=booking.check_in,
        check_out=booking.check_out,
        guests=booking.guests,
        total=booking.total,
        pay_now=booking.pay_now,
        pay_method=booking.pay_method,
        status=booking.status,
        guest_name=guest.name if guest else None,
        payment_status=payment_status(booking),
        cancelled_by=booking.cancelled_by,
        fee_refundable=booking.fee_refundable,
        refundable_now=booking.status in ("pending", "accepted") and guest_fee_refundable(booking.check_in, rule=booking.cancel_rule or place.cancel_rule),
        kind=booking.kind or "night",
        for_name=booking.for_name,
        for_phone=booking.for_phone,
        created_at=booking.created_at,
    )


def payment_status(booking: BookingRecord) -> str:
    """Card payments are simulated; wallet payments wait for an admin to check the transaction."""
    if booking.pay_method == "card":
        return "card"
    return booking.payment_status or "unpaid"


def _rows(db: Session, *conditions):
    query = (
        select(BookingRecord, Place, User)
        .join(Place, BookingRecord.place_id == Place.id)
        .outerjoin(User, BookingRecord.guest_id == User.id)
        .where(*conditions)
        .order_by(BookingRecord.created_at.desc())
    )
    return [_out(*row) for row in db.execute(query.limit(MAX_ROWS)).all()]


@router.get("/host/requests", response_model=list[RequestOut])
def host_requests(db: Session = Depends(get_db), host: User = Depends(require_host)):
    return _rows(db, Place.owner_id == host.id)


@router.get("/trips", response_model=list[RequestOut])
def trips(db: Session = Depends(get_db), user: User = Depends(require_user)):
    return _rows(db, BookingRecord.guest_id == user.id)


def decide(db: Session, host: User, reference: str, status: str) -> RequestOut:
    expire_stale(db, decline_taken=False)  # a taken-dates answer says "dates_taken" below
    booking = db.get(BookingRecord, reference)
    if booking is None:
        raise HTTPException(404, "request_not_found")
    place = db.get(Place, booking.place_id)
    if place.owner_id != host.id:
        raise HTTPException(403, "not_yours")
    if booking.status != "pending":
        raise HTTPException(409, "not_pending")
    if status == "accepted" and place.status == "suspended":
        raise HTTPException(409, "place_suspended")
    if status == "accepted" and payment_status(booking) not in ("card", "confirmed"):
        raise HTTPException(400, "payment_not_confirmed")
    with accept_lock:
        db.refresh(booking)  # what the guest or an admin did a moment ago counts (BE5-08)
        if booking.status != "pending":
            raise HTTPException(409, "not_pending")
        if status == "accepted":
            lock_place(db, Place, place.id)
            if is_taken(db, place.id, booking.check_in, booking.check_out, ignore=booking.reference):
                raise HTTPException(409, "dates_taken")
        booking.status = status
        db.commit()
    return _out(booking, place, db.get(User, booking.guest_id) if booking.guest_id else None)


@router.post("/host/requests/{reference}/accept", response_model=RequestOut)
def accept(reference: str, db: Session = Depends(get_db), host: User = Depends(require_host)):
    return decide(db, host, reference, "accepted")


@router.post("/host/requests/{reference}/decline", response_model=RequestOut)
def decline(reference: str, db: Session = Depends(get_db), host: User = Depends(require_host)):
    return decide(db, host, reference, "declined")
