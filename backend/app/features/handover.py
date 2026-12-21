"""WhatsApp handover: phones are shown once a booking request is accepted.

The guest sees the host's phone and the host sees the guest's, but only when that
person's phone is verified. Before acceptance nothing is shown.
"""

import re
from datetime import timedelta

from ..clock import syria_today
from fastapi import APIRouter, Depends
from pydantic import BaseModel
from sqlalchemy import or_, select
from sqlalchemy.orm import Session

from ..limits import MAX_ROWS
from ..auth import require_user
from ..db import get_db
from ..models import BookingRecord, Place, User

_ASCII = {**{ord(c): str(i) for i, c in enumerate("٠١٢٣٤٥٦٧٨٩")}, **{ord(c): str(i) for i, c in enumerate("۰۱۲۳۴۵۶۷۸۹")}}  # Arabic-keyboard digits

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


def international_digits(phone: str | None) -> str | None:
    """The number as international digits (no +), or None when it cannot be told which country it is in.

    +49…, 0049… and 49… are international. A number that starts with a single 0 is taken as Syrian only when it is a
    Syrian mobile number (09 and 8 more digits). Anything else with a leading 0, such as a German 0176…, is NOT turned
    into +963…: that would send a message to a stranger (UX-UMKHALED-01). The same rule is in frontend/src/phone.js.
    """
    if not phone:
        return None
    digits = "".join(c for c in phone.translate(_ASCII) if c.isdigit())
    if digits.startswith("00"):
        digits = digits[2:]
    elif digits.startswith("0"):
        if not re.fullmatch(r"09[0-9]{8}", digits):
            return None
        digits = "963" + digits[1:]
    return digits if 7 <= len(digits) <= 15 else None


def whatsapp_digits(phone: str | None) -> str | None:
    """International digits for wa.me, or None when the country is unclear (no button is better than a wrong one)."""
    return international_digits(phone)


@router.get("/handover", response_model=list[Contact])
def handover(db: Session = Depends(get_db), user: User = Depends(require_user)):
    """The other person of each accepted booking the user is part of."""
    rows = db.execute(
        select(BookingRecord, Place)
        .join(Place, BookingRecord.place_id == Place.id)
        .where(BookingRecord.status == "accepted", or_(BookingRecord.guest_id == user.id, Place.owner_id == user.id),
               BookingRecord.check_out >= syria_today() - timedelta(days=30))  # a stay long past does not keep the phone visible
        .order_by(BookingRecord.check_in)  # the soonest first: the cap must never cut tomorrow's guest (BE5-16)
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
