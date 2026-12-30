"""Booking requests for every service, with the same rules as stays.

- The price comes from the service's own quote, never from the browser.
- 10% is paid online (wallet with a transaction number, or a simulated card); the rest in cash.
- The provider accepts or declines; a wallet payment must first be confirmed by an admin.
- Only accepted bookings hold the dates; cancellations follow the stay rules.
"""

import secrets
from datetime import date, datetime, timedelta, timezone

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import exists, or_, select
from sqlalchemy.orm import Session

from ...limits import MAX_ROWS
from ...clock import syria_today
from ...auth import require_admin, require_host, require_user
from ...availability import accept_lock, lock_place
from ...expiry import expire_stale
from ...ratelimit import require
from ...booking_rules import NewNumber, clean_number, resend_transfer_number, pending_requests_like, refuse_own_listing, refuse_used_number
from ...data import BOOKING_FEE_PERCENT, WALLETS
from ...db import get_db
from ...models import User
from ...requests import payment_status
from ...schemas import PayMethod
from ...booking_rules import guest_fee_refundable
from ..handover import Contact, verified_phone, whatsapp_digits
from ..messages import UtcDatetime
from .models import ServiceBooking, ServiceListing

router = APIRouter(prefix="/api/services")
admin_router = APIRouter(prefix="/api/admin/service-bookings", dependencies=[Depends(require_admin)])


class PayDetails(BaseModel):
    """What every booking request carries besides the service's own choices."""

    pay_method: PayMethod
    transaction_number: str = Field("", max_length=40)
    for_name: str = Field("", max_length=80)
    for_phone: str = Field("", max_length=32)


def split(total: float) -> tuple[float, float]:
    """(pay now online, pay later in cash)."""
    pay_now = round(total * BOOKING_FEE_PERCENT / 100, 2)
    return pay_now, round(total - pay_now, 2)


def is_listing_taken(db: Session, listing_id: str, start: date, end: date, ignore: str | None = None) -> bool:
    """True if an accepted booking overlaps. Returning and starting on the same day is fine."""
    return db.scalar(select(exists().where(
        ServiceBooking.listing_id == listing_id,
        ServiceBooking.status == "accepted",
        ServiceBooking.start_date < end,
        ServiceBooking.end_date > start,
        ServiceBooking.reference != (ignore or ""),
    )))


def create_booking(db: Session, listing: ServiceListing, start: date, end: date, details: dict, total: float,
                   pay: PayDetails, user: User | None, recheck=None) -> ServiceBooking:
    """Save a pending request. `recheck` (events: are the seats still there?) runs under the same lock as the save, after
    the "same request again" check, so two orders at the same moment cannot both take the last seat (BE5-01)."""
    from ...main import someone_else  # here: main imports the features

    if user is None:
        raise HTTPException(401, "sign_in")  # an answer has to reach someone (PROD-04)
    require("booking", user, per_user=20, per_ip=40)

    for_name, for_phone = someone_else(pay)
    free = total <= 0  # a free event: nothing to pay, so no transfer number and no payment check (BE5-06)
    wallet = pay.pay_method in WALLETS and not free
    number = clean_number(pay.transaction_number) if wallet else ""
    if wallet and not number:
        raise HTTPException(400, "need_transaction")
    refuse_own_listing(listing.owner_id, user)
    with accept_lock:
        lock_place(db, ServiceListing, listing.id)
        for first in pending_requests_like(db, ServiceBooking, user, listing_id=listing.id, start_date=start, end_date=end,
                                           pay_method=pay.pay_method, total=total):
            # The same request sent again (a lost answer): keep the first. With another transfer number, or after the
            # admin rejected the first number, it is a correction and must not be thrown away (BE5-09).
            if first.details == details and first.for_name == for_name:
                if first.transaction_number != number or (first.for_phone or None) != (for_phone or None) or first.payment_status == "rejected":
                    refuse_used_number(db, pay.pay_method, number, user)  # a correction replaces the old number on the same request
                    first.transaction_number, first.for_phone = number, for_phone
                    if first.payment_status == "rejected":
                        first.payment_status, first.payment_checked_at = "unpaid", None
                    db.commit()
                return first
        refuse_used_number(db, pay.pay_method, number, user)
        if recheck is not None:
            recheck()
        booking = ServiceBooking(
            reference=f"DEMO-{secrets.token_hex(6).upper()}",
            service=listing.service, listing_id=listing.id, guest_id=user.id if user else None,
            start_date=start, end_date=end, details=details, total=total, pay_now=split(total)[0],
            pay_method=pay.pay_method, transaction_number=number, status="pending",
            payment_status="confirmed" if free else None,
            for_name=for_name, for_phone=for_phone,
        )
        db.add(booking)
        db.commit()
    return booking


class ServiceRequestOut(BaseModel):
    """Shaped like a stay request (app/requests.py), so the same lists can show both."""

    reference: str
    service: str
    listing_id: str
    place_id: str  # the listing, under the name the stay lists use
    place_name: dict[str, str]
    city: str | None
    check_in: date
    check_out: date
    total: float
    pay_now: float
    pay_method: str
    status: str
    guest_name: str | None
    payment_status: str = "unpaid"
    cancelled_by: str | None = None
    fee_refundable: bool | None = None
    refundable_now: bool = False
    kind: str
    for_name: str | None = None
    for_phone: str | None = None
    details: dict
    created_at: UtcDatetime


def _out(db: Session, booking: ServiceBooking, listing: ServiceListing | None = None) -> ServiceRequestOut:
    from .registry import SERVICES

    listing = listing or db.get(ServiceListing, booking.listing_id)
    guest = db.get(User, booking.guest_id) if booking.guest_id else None
    return ServiceRequestOut(
        reference=booking.reference, service=booking.service, listing_id=listing.id, place_id=listing.id,
        place_name=listing.title, city=listing.city, check_in=booking.start_date, check_out=booking.end_date,
        total=booking.total, pay_now=booking.pay_now, pay_method=booking.pay_method, status=booking.status,
        guest_name=guest.name if guest else None, payment_status=payment_status(booking),
        cancelled_by=booking.cancelled_by, fee_refundable=booking.fee_refundable,
        refundable_now=booking.status in ("pending", "accepted") and guest_fee_refundable(booking.start_date),
        kind=SERVICES[booking.service].pattern, for_name=booking.for_name, for_phone=booking.for_phone,
        details=booking.details or {}, created_at=booking.created_at,
    )


def _rows(db: Session, *conditions) -> list[ServiceRequestOut]:
    query = (select(ServiceBooking, ServiceListing).join(ServiceListing, ServiceBooking.listing_id == ServiceListing.id)
             .where(*conditions).order_by(ServiceBooking.created_at.desc()))
    return [_out(db, booking, listing) for booking, listing in db.execute(query.limit(MAX_ROWS)).all()]


def _find(db: Session, reference: str) -> tuple[ServiceBooking, ServiceListing]:
    booking = db.get(ServiceBooking, reference)
    if booking is None:
        raise HTTPException(404, "request_not_found")
    return booking, db.get(ServiceListing, booking.listing_id)


@router.get("/trips", response_model=list[ServiceRequestOut])
def trips(db: Session = Depends(get_db), user: User = Depends(require_user)):
    return _rows(db, ServiceBooking.guest_id == user.id)


@router.get("/requests", response_model=list[ServiceRequestOut])
def requests(db: Session = Depends(get_db), host: User = Depends(require_host)):
    return _rows(db, ServiceListing.owner_id == host.id)


def decide(db: Session, host: User, reference: str, status: str) -> ServiceRequestOut:
    expire_stale(db, decline_taken=False)  # a taken-dates answer says "dates_taken" below
    booking, listing = _find(db, reference)
    if listing.owner_id != host.id:
        raise HTTPException(403, "not_yours")
    if booking.status != "pending":
        raise HTTPException(409, "not_pending")
    if status == "accepted":
        if listing.status == "suspended":
            raise HTTPException(409, "place_suspended")
        if payment_status(booking) not in ("card", "confirmed"):
            raise HTTPException(400, "payment_not_confirmed")
        from .registry import SERVICES, SHARED_DAY

    with accept_lock:
        db.refresh(booking)  # what the guest or an admin did a moment ago counts (BE5-08)
        if booking.status != "pending":
            raise HTTPException(409, "not_pending")
        if status == "accepted":
            lock_place(db, ServiceListing, listing.id)
            # A driver can take several rides a day and an event sells many tickets a day (seats are
            # counted when ordering); other services hold their dates.
            if SERVICES[listing.service].pattern == "table":
                from .restaurants import check_accept  # here: it imports this module

                check_accept(db, listing, booking)
            if SERVICES[listing.service].pattern not in SHARED_DAY and \
                    is_listing_taken(db, listing.id, booking.start_date, booking.end_date, ignore=booking.reference):
                raise HTTPException(409, "dates_taken")
        booking.status = status
        db.commit()
    return _out(db, booking, listing)


@router.post("/requests/{reference}/accept", response_model=ServiceRequestOut)
def accept(reference: str, db: Session = Depends(get_db), host: User = Depends(require_host)):
    return decide(db, host, reference, "accepted")


@router.post("/requests/{reference}/decline", response_model=ServiceRequestOut)
def decline(reference: str, db: Session = Depends(get_db), host: User = Depends(require_host)):
    return decide(db, host, reference, "declined")


def _cancel(db: Session, booking: ServiceBooking, listing: ServiceListing, by: str, refundable: bool) -> ServiceRequestOut:
    if booking.start_date < syria_today():
        raise HTTPException(409, "too_late")
    booking.status, booking.cancelled_by = "cancelled", by
    booking.cancelled_at, booking.fee_refundable = datetime.now(timezone.utc), refundable
    db.commit()
    return _out(db, booking, listing)


@router.post("/trips/{reference}/cancel", response_model=ServiceRequestOut)
def guest_cancel(reference: str, db: Session = Depends(get_db), user: User = Depends(require_user)):
    booking, listing = _find(db, reference)
    if booking.guest_id != user.id:
        raise HTTPException(403, "not_yours")
    if booking.status not in ("pending", "accepted"):
        raise HTTPException(409, "cannot_cancel")
    return _cancel(db, booking, listing, "guest", guest_fee_refundable(booking.start_date))


@router.put("/trips/{reference}/payment", response_model=ServiceRequestOut)
def resend_number(reference: str, body: NewNumber, db: Session = Depends(get_db), user: User = Depends(require_user)):
    booking, listing = _find(db, reference)
    resend_transfer_number(db, booking, user, body)
    return _out(db, booking, listing)


@router.post("/requests/{reference}/cancel", response_model=ServiceRequestOut)
def provider_cancel(reference: str, db: Session = Depends(get_db), host: User = Depends(require_host)):
    booking, listing = _find(db, reference)
    if listing.owner_id != host.id:
        raise HTTPException(403, "not_yours")
    if booking.status != "accepted":
        raise HTTPException(409, "cannot_cancel")
    return _cancel(db, booking, listing, "host", True)


@router.get("/handover", response_model=list[Contact])
def handover(db: Session = Depends(get_db), user: User = Depends(require_user)):
    """Phones of the other side of accepted bookings, as for stays (app/features/handover.py)."""
    rows = db.execute(
        select(ServiceBooking, ServiceListing).join(ServiceListing, ServiceBooking.listing_id == ServiceListing.id)
        .where(ServiceBooking.status == "accepted", or_(ServiceBooking.guest_id == user.id, ServiceListing.owner_id == user.id),
               ServiceBooking.end_date >= syria_today() - timedelta(days=30))
        .order_by(ServiceBooking.start_date)  # the soonest first
        .limit(MAX_ROWS)
    ).all()
    contacts = []
    for booking, listing in rows:
        role = "guest" if booking.guest_id == user.id else "host"
        other_id = listing.owner_id if role == "guest" else booking.guest_id
        other = db.get(User, other_id) if other_id else None
        phone = verified_phone(other)
        contacts.append(Contact(reference=booking.reference, role=role, name=other.name if other else None,
                                phone=phone, whatsapp=whatsapp_digits(phone)))
    return contacts


# Admin: the same list and payment check as for stays (app/features/admin.py).


class AdminServiceBooking(ServiceRequestOut):
    transaction_number: str
    guest_email: str | None


def _admin_out(db: Session, booking: ServiceBooking, listing: ServiceListing) -> AdminServiceBooking:
    guest = db.get(User, booking.guest_id) if booking.guest_id else None
    return AdminServiceBooking(**_out(db, booking, listing).model_dump(), transaction_number=booking.transaction_number,
                               guest_email=guest.email if guest else None)


@admin_router.get("", response_model=list[AdminServiceBooking])
def admin_bookings(status: str = "", payment: str = "", pay_method: str = "", q: str = "", db: Session = Depends(get_db)):
    query = (select(ServiceBooking, ServiceListing).join(ServiceListing, ServiceBooking.listing_id == ServiceListing.id)
             .order_by(ServiceBooking.created_at.desc()))
    if status:
        query = query.where(ServiceBooking.status == status)
    if pay_method == "wallet":
        query = query.where(ServiceBooking.pay_method.in_(WALLETS))
    elif pay_method:
        query = query.where(ServiceBooking.pay_method == pay_method)
    if q.strip():
        needle = "%" + q.strip().replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_") + "%"
        query = query.where(or_(ServiceBooking.reference.ilike(needle, escape="\\"), ServiceBooking.listing_id.ilike(needle, escape="\\")))
    if payment == "card":
        query = query.where(ServiceBooking.pay_method == "card")
    elif payment == "unpaid":
        query = query.where(ServiceBooking.pay_method != "card", or_(ServiceBooking.payment_status.is_(None), ServiceBooking.payment_status == "unpaid"))
    elif payment:
        query = query.where(ServiceBooking.pay_method != "card", ServiceBooking.payment_status == payment)
    return [_admin_out(db, *row) for row in db.execute(query.limit(MAX_ROWS)).all()]


class PaymentDecision(BaseModel):
    status: str


@admin_router.post("/{reference}/payment", response_model=AdminServiceBooking)
def decide_payment(reference: str, body: PaymentDecision, db: Session = Depends(get_db)):
    if body.status not in ("confirmed", "rejected"):
        raise HTTPException(400, "bad_payment_status")
    booking, listing = _find(db, reference)
    if booking.pay_method not in WALLETS:
        raise HTTPException(400, "not_wallet")
    if booking.status != "pending":
        raise HTTPException(409, "not_pending")
    booking.payment_status = body.status
    booking.payment_checked_at = datetime.now(timezone.utc)  # the host's 48 hours start now (BE5-02)
    db.commit()
    return _admin_out(db, booking, listing)
