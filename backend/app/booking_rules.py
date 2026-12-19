"""Rules every new booking passes, for stays and for services alike.

- MON-06: nobody books (or reviews) their own listing.
- MON-07: a wallet transfer number belongs to one person. Another guest cannot reuse it; the same
  guest can, because the trip builder pays several legs of one trip with one transfer.
- MON-05: sending the exact same request twice (a retry after a lost answer) gives back the first
  one instead of making a second.
"""
from fastapi import HTTPException
from sqlalchemy import exists, or_, select
from sqlalchemy.orm import Session

from .models import BookingRecord, User


def refuse_own_listing(owner_id: int | None, user: User | None) -> None:
    if user is not None and owner_id is not None and owner_id == user.id:
        raise HTTPException(403, "own_listing")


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
