"""Reviews: after check-out of an accepted booking the guest may review it once,
and the host may reply once. Places keep their average rating and count."""

from datetime import date, datetime, timezone

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy.exc import IntegrityError
from sqlalchemy import DateTime, ForeignKey, String, func, select
from sqlalchemy.orm import Mapped, Session, mapped_column

from ..booking_rules import refuse_own_listing
from ..limits import MAX_ROWS
from ..clock import syria_today
from ..auth import optional_user, require_user
from ..db import Base, get_db
from ..models import BookingRecord, Place, User
from .messages import UtcDatetime

router = APIRouter(prefix="/api")

TEXT_MIN, TEXT_MAX = 10, 1000
REPLY_MAX = 1000


def _now() -> datetime:
    return datetime.now(timezone.utc)


def today() -> date:
    return syria_today()


class Review(Base):
    __tablename__ = "reviews"

    id: Mapped[int] = mapped_column(primary_key=True)
    booking_reference: Mapped[str] = mapped_column(ForeignKey("bookings.reference"), unique=True)
    place_id: Mapped[str] = mapped_column(ForeignKey("places.id"), index=True)
    guest_id: Mapped[int] = mapped_column(ForeignKey("users.id"))
    stars: Mapped[int]
    text: Mapped[str] = mapped_column(String(TEXT_MAX))
    reply: Mapped[str | None] = mapped_column(String(REPLY_MAX))
    replied_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_now)


class ReviewIn(BaseModel):
    reference: str
    stars: int
    text: str


class ReplyIn(BaseModel):
    text: str


class ReviewOut(BaseModel):
    id: int
    place_id: str
    guest_name: str
    stars: int
    text: str
    reply: str | None
    created_at: UtcDatetime
    replied_at: UtcDatetime | None
    can_reply: bool = False  # the signed-in user owns the place and has not replied yet


class TripReview(BaseModel):
    reference: str
    state: str  # can (may write one now) or done (already written)


def _out(review: Review, guest: User | None, can_reply: bool = False) -> ReviewOut:
    return ReviewOut(
        id=review.id,
        place_id=review.place_id,
        guest_name=(guest.name.split() or [""])[0] if guest else "",  # first name only
        stars=review.stars,
        text=review.text,
        reply=review.reply,
        created_at=review.created_at,
        replied_at=review.replied_at,
        can_reply=can_reply,
    )


def can_review(booking: BookingRecord) -> bool:
    return booking.status == "accepted" and today() >= booking.check_out


def update_rating(db: Session, place: Place) -> None:
    count, average = db.execute(
        select(func.count(Review.id), func.avg(Review.stars)).where(Review.place_id == place.id)
    ).one()
    place.review_count = count
    place.rating = round(average, 2) if count else None


@router.get("/places/{place_id}/reviews", response_model=list[ReviewOut])
def place_reviews(place_id: str, db: Session = Depends(get_db), user: User | None = Depends(optional_user)):
    place = db.get(Place, place_id)
    if place is None or place.status != "live":
        raise HTTPException(404, "place_not_found")
    rows = db.execute(
        select(Review, User)
        .outerjoin(User, Review.guest_id == User.id)
        .where(Review.place_id == place_id)
        .order_by(Review.created_at.desc(), Review.id.desc())
        .limit(MAX_ROWS)
    ).all()
    owner = user is not None and place.owner_id == user.id
    return [_out(review, guest, owner and review.reply is None) for review, guest in rows]


@router.get("/reviews/trips", response_model=list[TripReview])
def trip_reviews(db: Session = Depends(get_db), user: User = Depends(require_user)):
    """Which of the user's trips may be reviewed now, or already were."""
    bookings = db.scalars(
        select(BookingRecord).where(BookingRecord.guest_id == user.id).order_by(BookingRecord.created_at.desc()).limit(MAX_ROWS)
    ).all()
    done = set(db.scalars(select(Review.booking_reference).where(Review.guest_id == user.id)))
    result = []
    for booking in bookings:
        if booking.reference in done:
            result.append(TripReview(reference=booking.reference, state="done"))
        elif can_review(booking):
            result.append(TripReview(reference=booking.reference, state="can"))
    return result


@router.post("/reviews", response_model=ReviewOut, status_code=201)
def write_review(body: ReviewIn, db: Session = Depends(get_db), user: User = Depends(require_user)):
    booking = db.get(BookingRecord, body.reference)
    if booking is None:
        raise HTTPException(404, "request_not_found")
    if booking.guest_id != user.id:
        raise HTTPException(403, "not_yours")
    refuse_own_listing(db.get(Place, booking.place_id).owner_id, user)
    if booking.status != "accepted":
        raise HTTPException(409, "not_accepted")
    if today() < booking.check_out:
        raise HTTPException(409, "too_early")
    if not 1 <= body.stars <= 5:
        raise HTTPException(400, "bad_stars")
    text = body.text.strip()
    if not TEXT_MIN <= len(text) <= TEXT_MAX:
        raise HTTPException(400, "review_length")
    if db.scalar(select(Review.id).where(Review.booking_reference == booking.reference)) is not None:
        raise HTTPException(409, "already_reviewed")
    review = Review(booking_reference=booking.reference, place_id=booking.place_id, guest_id=user.id, stars=body.stars, text=text)
    db.add(review)
    try:
        db.flush()
    except IntegrityError:  # a double click: the first one is saved (BE4-20)
        db.rollback()
        raise HTTPException(409, "already_reviewed") from None
    update_rating(db, db.get(Place, booking.place_id))
    db.commit()
    return _out(review, user)


@router.post("/reviews/{review_id}/reply", response_model=ReviewOut)
def reply(review_id: int, body: ReplyIn, db: Session = Depends(get_db), user: User = Depends(require_user)):
    review = db.get(Review, review_id)
    if review is None:
        raise HTTPException(404, "review_not_found")
    if db.get(Place, review.place_id).owner_id != user.id:
        raise HTTPException(403, "not_yours")
    if review.reply is not None:
        raise HTTPException(409, "already_replied")
    text = body.text.strip()
    if not 1 <= len(text) <= REPLY_MAX:
        raise HTTPException(400, "reply_length")
    review.reply = text
    review.replied_at = _now()
    db.commit()
    return _out(review, db.get(User, review.guest_id))
