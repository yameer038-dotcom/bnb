"""Rules every new booking passes, for stays and for services alike.

- MON-06: nobody books (or reviews) their own listing.
- MON-07: a wallet transfer number belongs to one person. Another guest cannot reuse it; the same
  guest can, because the trip builder pays several legs of one trip with one transfer.
- MON-05: sending the exact same request twice (a retry after a lost answer) gives back the first
  one instead of making a second.
"""
from fastapi import HTTPException
from pydantic import BaseModel
from sqlalchemy import exists, or_, select
from sqlalchemy.orm import Session

from datetime import date, timedelta

from .clock import syria_today
from .models import BookingRecord, User

# How many days before the first day a guest may cancel and get the 10% booking fee back. The host of a home
# picks one of the three (default moderate); cars, rides, tours and tickets use the default. The screens
# (frontend/src/trustFormat.js FULL_REFUND_DAYS) say the same, and the server decides (MON-01).
FULL_REFUND_DAYS = {"flexible": 1, "moderate": 5, "firm": 14}
DEFAULT_RULE = "moderate"

# How far ahead anything can be booked: stays, cars, rides and tours (and the trip builder's start). One number, so a
# trip planned two years ahead does not fail on its guide step (E2E-04).
MAX_DAYS_AHEAD = 730


def refuse_too_far(first_day: date) -> None:
    if first_day > syria_today() + timedelta(days=MAX_DAYS_AHEAD):
        raise HTTPException(400, "too_far_ahead")


def guest_fee_refundable(first_day: date, today: date | None = None, rule: str | None = None) -> bool:
    days = FULL_REFUND_DAYS.get(rule or DEFAULT_RULE, FULL_REFUND_DAYS[DEFAULT_RULE])
    return (first_day - (today or syria_today())).days >= days


def refuse_own_listing(owner_id: int | None, user: User | None) -> None:
    if user is not None and owner_id is not None and owner_id == user.id:
        raise HTTPException(403, "own_listing")


def own_services(db: Session, user_id: int | None) -> set[str]:
    """The cars, rides and tours this person offers: a trip put together for them must not contain one, booking it is refused."""
    from .features.services.models import ServiceListing

    return set(db.scalars(select(ServiceListing.id).where(ServiceListing.owner_id == user_id))) if user_id else set()


def refuse_used_number(db: Session, method: str, number: str, user: User | None) -> None:
    """409 transaction_used when someone else already sent this number (and it was not rejected)."""
    if not number:
        return
    from .features.services.models import ServiceBooking

    for model in (BookingRecord, ServiceBooking):
        conditions = [
            model.pay_method == method,
            model.transaction_number == number,
            or_(model.payment_status.is_(None), model.payment_status != "rejected"),
        ]
        if user is not None:
            conditions.append(or_(model.guest_id.is_(None), model.guest_id != user.id))
        if db.scalar(select(exists().where(*conditions))):
            raise HTTPException(409, "transaction_used")


def pending_requests_like(db: Session, model, user: User | None, **same) -> list:
    """This guest's pending requests that match on the given columns (empty for visitors without an account)."""
    if user is None:
        return []
    query = select(model).where(model.guest_id == user.id, model.status == "pending",
                                *[getattr(model, column) == value for column, value in same.items()])
    return list(db.scalars(query.limit(5)))


_DIGITS = {**{ord(c): str(i) for i, c in enumerate("٠١٢٣٤٥٦٧٨٩")}, **{ord(c): str(i) for i, c in enumerate("۰۱۲۳۴۵۶۷۸۹")}}


def clean_number(raw: str) -> str:
    """A wallet transfer number as plain 0-9, or "" when it is not a number. Arabic-keyboard digits become 0-9, so
    the same number typed two ways is still the same number (MON-07); other 'digits' such as ² are refused."""
    number = raw.strip().translate(_DIGITS)
    return number if number.isascii() and number.isdigit() else ""


class NewNumber(BaseModel):
    transaction_number: str


def resend_transfer_number(db: Session, booking, user: User, body: NewNumber) -> None:
    """UX-01: the admin rejected the wallet payment; the guest sends the right number once more and the
    request goes back to waiting for the admin's check."""
    if booking.guest_id != user.id:
        raise HTTPException(403, "not_yours")
    if booking.status != "pending" or booking.payment_status != "rejected":
        raise HTTPException(409, "cannot_resend")
    number = clean_number(body.transaction_number)
    if not number or len(number) > 40:
        raise HTTPException(400, "need_transaction")
    refuse_used_number(db, booking.pay_method, number, user)
    booking.transaction_number = number
    booking.payment_status = "unpaid"
    booking.payment_checked_at = None  # back to waiting for the admin; the 48 hours start again when it is checked
    db.commit()
