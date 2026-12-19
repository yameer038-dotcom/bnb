"""WhatsApp handover: phones are shown once a booking request is accepted.

The guest sees the host's phone and the host sees the guest's, but only when that
person's phone is verified. Before acceptance nothing is shown.
"""

from fastapi import APIRouter, Depends
from pydantic import BaseModel
from sqlalchemy import or_, select
from sqlalchemy.orm import Session

from ..limits import MAX_ROWS
from ..auth import require_user
from ..db import get_db
from ..models import BookingRecord, Place, User

router = APIRouter(prefix="/api")


class Contact(BaseModel):
    reference: str
    role: str  # guest or host: which side the signed-in user is on
    name: str | None
    phone: str | None  # only a verified phone
    whatsapp: str | None  # the phone as digits for https://wa.me/<digits>


def verified_phone(user: User | None) -> str | None:
    if user is None or not user.phone_verified or not (user.phone or "").strip():
        return None
    return user.phone.strip()


def whatsapp_digits(phone: str | None) -> str | None:
    """International digits for wa.me: +963…, 00963… and Syrian 09… all give 963…."""
    if not phone:
        return None
    digits = "".join(c for c in phone if c.isdigit())
    if digits.startswith("00"):
        digits = digits[2:]
    elif digits.startswith("0"):
        digits = "963" + digits[1:]
    return digits or None


@router.get("/handover", response_model=list[Contact])
def handover(db: Session = Depends(get_db), user: User = Depends(require_user)):
    """The other person of each accepted booking the user is part of."""
    rows = db.execute(
        select(BookingRecord, Place)
        .join(Place, BookingRecord.place_id == Place.id)
        .where(BookingRecord.status == "accepted", or_(BookingRecord.guest_id == user.id, Place.owner_id == user.id))
        .limit(MAX_ROWS)
    ).all()
    contacts = []
    for booking, place in rows:
        role = "guest" if booking.guest_id == user.id else "host"
        other_id = place.owner_id if role == "guest" else booking.guest_id
        other = db.get(User, other_id) if other_id else None
        phone = verified_phone(other)
        contacts.append(Contact(
            reference=booking.reference,
            role=role,
            name=other.name if other else None,
            phone=phone,
            whatsapp=whatsapp_digits(phone),
        ))
    return contacts
