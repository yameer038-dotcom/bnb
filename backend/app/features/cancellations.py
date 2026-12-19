"""Cancelling a booking. The demo only records whether the booking fee is refundable; no money moves.

A guest may cancel a pending or accepted booking: the fee is refundable when the
cancellation is more than FREE_DAYS days before check-in. A host may cancel an
accepted booking, and then the fee is always refundable. Only accepted bookings
block dates, so a cancelled booking frees them.
"""

from datetime import date, datetime, timezone

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from ..clock import syria_today
from ..auth import require_host, require_user
from ..booking_rules import NewNumber, resend_transfer_number
from ..db import get_db
from ..models import BookingRecord, Place, User
from ..requests import RequestOut, _out

FREE_DAYS = 7

router = APIRouter(prefix="/api")


def guest_fee_refundable(check_in: date, today: date | None = None) -> bool:
    return (check_in - (today or syria_today())).days > FREE_DAYS


def _booking(db: Session, reference: str) -> tuple[BookingRecord, Place]:
    booking = db.get(BookingRecord, reference)
    if booking is None:
        raise HTTPException(404, "request_not_found")
    return booking, db.get(Place, booking.place_id)


def _cancel(db: Session, booking: BookingRecord, place: Place, by: str, refundable: bool) -> RequestOut:
    if booking.check_in < syria_today():
        raise HTTPException(409, "too_late")
    booking.status = "cancelled"
    booking.cancelled_by = by
    booking.cancelled_at = datetime.now(timezone.utc)
    booking.fee_refundable = refundable
    db.commit()
    return _out(booking, place, db.get(User, booking.guest_id) if booking.guest_id else None)


@router.post("/trips/{reference}/cancel", response_model=RequestOut)
def guest_cancel(reference: str, db: Session = Depends(get_db), user: User = Depends(require_user)):
    booking, place = _booking(db, reference)
    if booking.guest_id != user.id:
        raise HTTPException(403, "not_yours")
    if booking.status not in ("pending", "accepted"):
        raise HTTPException(409, "cannot_cancel")
    return _cancel(db, booking, place, "guest", guest_fee_refundable(booking.check_in))


@router.put("/trips/{reference}/payment", response_model=RequestOut)
def resend_number(reference: str, body: NewNumber, db: Session = Depends(get_db), user: User = Depends(require_user)):
    booking, place = _booking(db, reference)
    resend_transfer_number(db, booking, user, body)
    return _out(booking, place, db.get(User, booking.guest_id))


@router.post("/host/requests/{reference}/cancel", response_model=RequestOut)
def host_cancel(reference: str, db: Session = Depends(get_db), host: User = Depends(require_host)):
    booking, place = _booking(db, reference)
    if place.owner_id != host.id:
        raise HTTPException(403, "not_yours")
    if booking.status != "accepted":
        raise HTTPException(409, "cannot_cancel")
    return _cancel(db, booking, place, "host", True)
