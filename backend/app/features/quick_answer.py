"""Tap to accept: a link a host or driver opens to answer one request without signing in.

The link holds a signed note of which request it is and until when. It works only while the request still waits and only
for whoever owns the listing now; answering goes through the same rules as the signed-in pages. Opening the link changes
nothing (link previews open them too): accepting or declining is a button. The page shows no guest name, phone or note.
"""

import base64
import hashlib
import hmac
import os
import secrets
import time
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from .. import requests as stay_requests
from ..auth import require_admin
from ..db import get_db
from ..limits import MAX_ROWS
from ..models import BookingRecord, Place, User
from ..ratelimit import require
from ..requests import payment_status
from .verification import private_dir
from .services import bookings as service_bookings
from .services.models import ServiceBooking, ServiceListing

DAYS = 7  # a request expires sooner than this by itself
router = APIRouter()
guest_router = APIRouter(prefix="/api/respond", tags=["tap to accept"])
admin_router = APIRouter(prefix="/api/admin/respond-links", dependencies=[Depends(require_admin)], tags=["tap to accept"])


def _key() -> bytes:
    """One secret per installation, kept with the private files."""
    path = private_dir() / "link.key"
    if not path.exists():
        path.parent.mkdir(parents=True, exist_ok=True)
        try:
            with path.open("xb") as handle:
                handle.write(secrets.token_bytes(32))
        except FileExistsError:  # another request made it just now
            pass
    return path.read_bytes()


def _sign(body: str) -> str:
    return base64.urlsafe_b64encode(hmac.new(_key(), body.encode(), hashlib.sha256).digest()[:18]).decode()


def token_for(reference: str, owner_id: int) -> str:
    body = f"{reference}.{owner_id}.{int(time.time()) + DAYS * 86400}"
    return f"{body}.{_sign(body)}"


def read_token(token: str) -> tuple[str, int]:
    """(request reference, owner id), or 404 for anything else: forged, changed or too old all look the same."""
    body, _, signature = token.rpartition(".")
    try:
        reference, owner_id, until = body.split(".")
        good = hmac.compare_digest(signature.encode(), _sign(body).encode()) and int(until) >= time.time()
        owner = int(owner_id)
    except ValueError as error:
        raise HTTPException(404, "link_not_valid") from error
    if not good:
        raise HTTPException(404, "link_not_valid")
    return reference, owner


def link_for(reference: str, owner_id: int) -> str:
    """The full address when PUBLIC_URL is set (the live site), else the part after the site's address."""
    return f"{os.environ.get('PUBLIC_URL', '').rstrip('/')}/#/respond?token={token_for(reference, owner_id)}"


def _find(db: Session, token: str) -> tuple[object, object, User]:
    reference, owner_id = read_token(token)
    booking = db.get(BookingRecord, reference) or db.get(ServiceBooking, reference)
    listing = None
    if booking is not None:
        listing = db.get(Place, booking.place_id) if isinstance(booking, BookingRecord) else db.get(ServiceListing, booking.listing_id)
    owner = db.get(User, owner_id)
    if listing is None or owner is None or listing.owner_id != owner.id or owner.email.endswith("@deleted.invalid"):
        raise HTTPException(404, "link_not_valid")
    return booking, listing, owner


def _summary(booking, listing) -> dict:
    stay = isinstance(booking, BookingRecord)
    details = {} if stay else booking.details or {}
    return {
        "reference": booking.reference, "kind": "stay" if stay else booking.service, "name": listing.name if stay else listing.title,
        "start": booking.check_in if stay else booking.start_date, "end": booking.check_out if stay else booking.end_date,
        "people": booking.guests if stay else details.get("people") or details.get("passengers"),
        "time": details.get("time"), "from": details.get("start"), "to": details.get("end"),
        "total": booking.total, "status": booking.status, "paid_checked": payment_status(booking) in ("card", "confirmed"),
    }


class Token(BaseModel):
    token: str = Field(min_length=10, max_length=300)


@guest_router.post("/info")
def info(body: Token, db: Session = Depends(get_db)):
    require("respond_link", per_ip=200)
    booking, listing, _ = _find(db, body.token)
    return _summary(booking, listing)


@guest_router.post("/{answer}")
def respond(answer: Literal["accept", "decline"], body: Token, db: Session = Depends(get_db)):
    require("respond_link", per_ip=200)
    booking, listing, owner = _find(db, body.token)
    status = "accepted" if answer == "accept" else "declined"
    decide = stay_requests.decide if isinstance(booking, BookingRecord) else service_bookings.decide
    decide(db, owner, booking.reference, status)  # the same checks as the signed-in pages
    db.refresh(booking)
    return _summary(booking, listing)


@admin_router.get("")
def waiting(db: Session = Depends(get_db)):
    """Requests that wait for an answer, each with its link, for staff to pass on by whatever reaches the owner."""
    out = []
    stays = db.execute(select(BookingRecord, Place).join(Place, BookingRecord.place_id == Place.id)
                       .where(BookingRecord.status == "pending").order_by(BookingRecord.check_in).limit(MAX_ROWS)).all()
    others = db.execute(select(ServiceBooking, ServiceListing).join(ServiceListing, ServiceBooking.listing_id == ServiceListing.id)
                        .where(ServiceBooking.status == "pending").order_by(ServiceBooking.start_date).limit(MAX_ROWS)).all()
    for booking, listing in [*stays, *others]:
        owner = db.get(User, listing.owner_id) if listing.owner_id else None
        out.append({**_summary(booking, listing), "owner": owner.name if owner else None, "phone": owner.phone if owner else None,
                    "link": link_for(booking.reference, owner.id) if owner else None})
    return out


router.include_router(guest_router)
router.include_router(admin_router)
