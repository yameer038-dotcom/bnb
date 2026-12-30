"""A person's control over their own data (LEGAL-02): change the password, download everything the app
holds about them, delete the account.

Deleting keeps what the money records need and nothing else: bookings stay (their dates and amounts,
with the person's name removed), listings with bookings are taken offline, everything personal goes:
the phone, the ID photos, messages, saved places, assistant chats, reports and codes.
"""
import json
import logging
import secrets
from datetime import date, datetime, timedelta, timezone

from fastapi import APIRouter, Depends, HTTPException, Request, Response
from pydantic import BaseModel, Field, field_validator
from sqlalchemy import delete, func, or_, select
from sqlalchemy.orm import Session

from ..auth import COOKIE, SESSION_DAYS, _token_hash, hash_password, require_user, verify_password
from ..availability import accept_lock
from ..clock import syria_today
from ..db import get_db
from ..models import AuthSession, BookingRecord, Place, User
from ..schemas import _clean_email
from ..ratelimit import require
from ..storage import remove_files
from .assistant import AssistantConversation
from .medical_trips import MedicalTrip
from .messages import Conversation, Message
from .reports import Report
from .reviews import Review
from .services.models import ServiceBooking, ServiceListing
from .syria_details import SavedPlace
from .trust import LoginFailure, OneTimeCode
from .verification import Verification, private_dir

router = APIRouter(prefix="/api/account")


class PasswordChange(BaseModel):
    old_password: str = Field(max_length=200)
    new_password: str = Field(min_length=8, max_length=200)


class PasswordConfirm(BaseModel):
    password: str = Field(max_length=200)


def _check_password(user: User, password: str) -> None:
    if not verify_password(password, user.password_hash):
        raise HTTPException(403, "wrong_password")


@router.post("/password")
def change_password(body: PasswordChange, request: Request, db: Session = Depends(get_db), user: User = Depends(require_user)):
    """The new password replaces the old one and every other signed-in browser is signed out."""
    require("password", user, per_user=10, per_ip=30)
    _check_password(user, body.old_password)
    user.password_hash = hash_password(body.new_password)
    keep = _token_hash(request.cookies.get(COOKIE, ""))
    db.execute(delete(AuthSession).where(AuthSession.user_id == user.id, AuthSession.token_hash != keep))
    db.commit()
    return {"ok": True}


class EmailChange(BaseModel):
    password: str = Field(max_length=200)
    new_email: str = Field(max_length=254)

    _email = field_validator("new_email")(_clean_email)


@router.put("/email")
def change_email(body: EmailChange, request: Request, db: Session = Depends(get_db), user: User = Depends(require_user)):
    """A new sign-in email (LEGAL-02). It needs the password, signs out every other browser, and the old address is told."""
    require("email_change", user, per_user=5, per_ip=20)
    _check_password(user, body.password)
    if body.new_email == user.email:
        raise HTTPException(400, "same_email")
    if db.scalar(select(func.count()).where(User.email == body.new_email)):
        raise HTTPException(409, "email_taken")
    old = user.email
    user.email = body.new_email
    keep = _token_hash(request.cookies.get(COOKIE, ""))
    db.execute(delete(AuthSession).where(AuthSession.user_id == user.id, AuthSession.token_hash != keep))
    db.commit()
    try:  # the old address hears about it: that is how an owner notices a stranger changing it
        from . import notify

        notify.send("email", old, "SYRIAbnb: the sign-in email of your account was changed. If this was not you, reset your password.\n"
                                  "تم تغيير بريد الدخول لحسابك في SYRIAbnb. إذا لم تكن أنت، أعد تعيين كلمة السر.")
    except Exception:  # the change is done; a failed notice is not a reason to undo it
        logging.getLogger("account").warning("could not tell the old address about an email change")
    return {"email": user.email}


class SessionOut(BaseModel):
    id: str
    started_at: datetime
    expires_at: datetime
    current: bool


def _session_out(row: AuthSession, current_hash: str) -> SessionOut:
    expires = row.expires_at.replace(tzinfo=timezone.utc)
    return SessionOut(id=row.token_hash[:16], started_at=expires - timedelta(days=SESSION_DAYS), expires_at=expires,
                      current=row.token_hash == current_hash)


@router.get("/sessions", response_model=list[SessionOut])
def my_sessions(request: Request, db: Session = Depends(get_db), user: User = Depends(require_user)):
    """The browsers that are signed in to this account (LEGAL-02)."""
    mine = _token_hash(request.cookies.get(COOKIE, ""))
    rows = db.scalars(select(AuthSession).where(AuthSession.user_id == user.id, AuthSession.expires_at > AuthSession.now())
                      .order_by(AuthSession.expires_at.desc()).limit(50)).all()
    return [_session_out(row, mine) for row in rows]


@router.post("/sessions/end-others")
def end_other_sessions(request: Request, db: Session = Depends(get_db), user: User = Depends(require_user)):
    keep = _token_hash(request.cookies.get(COOKIE, ""))
    ended = db.execute(delete(AuthSession).where(AuthSession.user_id == user.id, AuthSession.token_hash != keep)).rowcount
    db.commit()
    return {"ended": ended}


@router.delete("/sessions/{session_id}")
def end_session_by_id(session_id: str, request: Request, db: Session = Depends(get_db), user: User = Depends(require_user)):
    if len(session_id) != 16:
        raise HTTPException(404, "session_not_found")
    row = next((r for r in db.scalars(select(AuthSession).where(AuthSession.user_id == user.id))
                if r.token_hash[:16] == session_id), None)  # an exact match: '%' and '_' mean nothing here
    if row is None:
        raise HTTPException(404, "session_not_found")
    if row.token_hash == _token_hash(request.cookies.get(COOKIE, "")):
        raise HTTPException(409, "this_browser")  # use sign out for this one
    db.delete(row)
    db.commit()
    return {"ok": True}


def _iso(value):
    return value.isoformat() if isinstance(value, (datetime, date)) else value


def _row(obj, *columns) -> dict:
    return {column: _iso(getattr(obj, column)) for column in columns}


@router.get("/export")
def export_my_data(db: Session = Depends(get_db), user: User = Depends(require_user)):
    """Everything the app holds about this person, as a JSON file."""
    require("export", user, per_user=5, per_ip=20)
    from . import medical_care
    from .medical_files import MedicalFile
    from .medical_review import MedicalDoctor, MedicalReview

    my_trips = select(MedicalTrip.reference).where(MedicalTrip.user_id == user.id)
    verification = db.get(Verification, user.id)
    places = db.scalars(select(Place).where(Place.owner_id == user.id)).all()
    listings = db.scalars(select(ServiceListing).where(ServiceListing.owner_id == user.id)).all()
    mine = or_(Conversation.guest_id == user.id, Conversation.host_id == user.id)
    data = {
        "exported_at": _iso(datetime.now().astimezone()),
        "account": _row(user, "id", "email", "name", "role", "phone", "phone_verified", "created_at"),
        "stay_bookings": [_row(b, "reference", "place_id", "check_in", "check_out", "guests", "pay_method", "transaction_number",
                               "total", "pay_now", "status", "payment_status", "for_name", "for_phone", "created_at")
                          for b in db.scalars(select(BookingRecord).where(BookingRecord.guest_id == user.id))],
        "service_bookings": [_row(b, "reference", "service", "listing_id", "start_date", "end_date", "pay_method", "transaction_number",
                                  "total", "pay_now", "status", "payment_status", "for_name", "for_phone", "details", "created_at")
                             for b in db.scalars(select(ServiceBooking).where(ServiceBooking.guest_id == user.id))],
        "medical_trips": [_row(t, "reference", "clinic_id", "procedure", "start_date", "end_date", "guests", "phone", "total", "status",
                               "package", "created_at")
                          for t in db.scalars(select(MedicalTrip).where(MedicalTrip.user_id == user.id))],
        "medical_files": [_row(f, "trip_reference", "kind", "name", "created_at")
                          for f in db.scalars(select(MedicalFile).where(MedicalFile.user_id == user.id))],
        "medical_reviews": [_row(r, "trip_reference", "decision", "note", "price_estimate", "created_at")
                            for r in db.scalars(select(MedicalReview).where(MedicalReview.trip_reference.in_(my_trips)))],
        "doctor_of_clinics": list(db.scalars(select(MedicalDoctor.clinic_id).where(MedicalDoctor.user_id == user.id))),
        **medical_care.export(db, my_trips),
        "my_places": [_row(p, "id", "name", "city", "status", "price") for p in places],
        "my_service_listings": [_row(s, "id", "service", "title", "city", "status", "price") for s in listings],
        "reviews": [_row(r, "booking_reference", "place_id", "stars", "text", "reply", "created_at")
                    for r in db.scalars(select(Review).where(Review.guest_id == user.id))],
        "messages": [{**_row(m, "conversation_id", "text", "created_at"), "sent_by_me": m.sender_id == user.id}
                     for m in db.scalars(select(Message).join(Conversation, Message.conversation_id == Conversation.id).where(mine).order_by(Message.id))],
        "saved_places": [_row(s, "place_id", "created_at") for s in db.scalars(select(SavedPlace).where(SavedPlace.user_id == user.id))],
        "reports_i_sent": [_row(r, "place_id", "reason", "text", "status", "created_at")
                           for r in db.scalars(select(Report).where(Report.user_id == user.id))],
        "assistant_chats": [{**_row(c, "id", "turns", "updated_at"), "history": c.messages}
                            for c in db.scalars(select(AssistantConversation).where(AssistantConversation.user_id == user.id))],
        "verification": None if verification is None else {
            **_row(verification, "status", "reason", "offers", "sent_at", "verified_at", "decided_at", "history"),
            "photos_on_file": sorted((verification.files or {}).keys()),  # the images themselves are shown only to the admin who checks them
        },
    }
    body = json.dumps(data, ensure_ascii=False, indent=2, default=str)
    return Response(body, media_type="application/json",
                    headers={"Content-Disposition": 'attachment; filename="syriabnb-my-data.json"', "Cache-Control": "no-store"})


def _open_bookings(db: Session, user: User) -> int:
    today = syria_today()
    live = ("pending", "accepted")
    as_guest = (
        db.scalar(select(func.count()).where(BookingRecord.guest_id == user.id, BookingRecord.status.in_(live), BookingRecord.check_out >= today))
        + db.scalar(select(func.count()).where(ServiceBooking.guest_id == user.id, ServiceBooking.status.in_(live), ServiceBooking.end_date >= today))
    )
    as_host = (
        db.scalar(select(func.count()).select_from(BookingRecord).join(Place, BookingRecord.place_id == Place.id)
                  .where(Place.owner_id == user.id, BookingRecord.status.in_(live), BookingRecord.check_out >= today))
        + db.scalar(select(func.count()).select_from(ServiceBooking).join(ServiceListing, ServiceBooking.listing_id == ServiceListing.id)
                    .where(ServiceListing.owner_id == user.id, ServiceBooking.status.in_(live), ServiceBooking.end_date >= today))
    )
    medical = db.scalar(select(func.count()).where(MedicalTrip.user_id == user.id, MedicalTrip.status.in_(("requested", "confirmed")),
                                                    MedicalTrip.end_date >= today))
    return as_guest + as_host + medical


@router.delete("")
def delete_account(body: PasswordConfirm, response: Response, db: Session = Depends(get_db), user: User = Depends(require_user)):
    require("delete_account", user, per_user=5, per_ip=20)
    _check_password(user, body.password)
    if user.role == "admin":
        raise HTTPException(403, "admin_cannot_delete")
    with accept_lock:  # nobody may save a booking or a trip between the check and the deletion
        if _open_bookings(db, user):
            raise HTTPException(409, "open_bookings")  # cancel or finish them first

        # ID photos and proof papers
        verification = db.get(Verification, user.id)
        if verification is not None:
            for name in (verification.files or {}).values():
                (private_dir() / name).unlink(missing_ok=True)
            db.delete(verification)

        # messages, in both directions: a conversation needs two people
        conversation_ids = list(db.scalars(select(Conversation.id).where(or_(Conversation.guest_id == user.id, Conversation.host_id == user.id))))
        if conversation_ids:
            db.execute(delete(Message).where(Message.conversation_id.in_(conversation_ids)))
            db.execute(delete(Conversation).where(Conversation.id.in_(conversation_ids)))
        db.execute(delete(Message).where(Message.sender_id == user.id))

        # medical reports (before the trips go: the reviews and the log are found through them), and being a doctor
        from .medical_files import MedicalAccessLog, MedicalFile, remove_stored
        from .medical_review import MedicalDoctor, MedicalReview

        my_trips = select(MedicalTrip.reference).where(MedicalTrip.user_id == user.id)
        medical_names = list(db.scalars(select(MedicalFile.stored_name).where(MedicalFile.user_id == user.id)))
        db.execute(delete(MedicalFile).where(MedicalFile.user_id == user.id))
        for model in (MedicalReview, MedicalAccessLog):
            db.execute(delete(model).where(model.trip_reference.in_(my_trips)))
        from . import medical_care

        medical_care.forget(db, my_trips)
        db.execute(delete(MedicalDoctor).where(MedicalDoctor.user_id == user.id))

        # what they saved, asked the assistant, reported, and the codes and sessions of the account
        for model in (SavedPlace, AssistantConversation, MedicalTrip, Report, OneTimeCode, AuthSession):
            db.execute(delete(model).where(model.user_id == user.id))
        db.execute(delete(LoginFailure).where(LoginFailure.email == user.email))

        # reviews they wrote: the text is personal, so the reviews go and the homes' ratings are worked out again
        from .reviews import update_rating

        reviewed_ids = set()
        for review in db.scalars(select(Review).where(Review.guest_id == user.id)).all():
            reviewed_ids.add(review.place_id)
            db.delete(review)
        db.flush()
        for place_id in reviewed_ids:
            reviewed = db.get(Place, place_id)
            if reviewed is not None:
                update_rating(db, reviewed)

        # listings: gone when nothing was ever booked, otherwise offline (their bookings are money records)
        photo_names: list[str] = []
        for place in db.scalars(select(Place).where(Place.owner_id == user.id)).all():
            if db.scalar(select(func.count()).where(BookingRecord.place_id == place.id)):
                place.status = "draft"
            else:
                photo_names += place.photos
                db.execute(delete(Report).where(Report.place_id == place.id))
                db.delete(place)
        for listing in db.scalars(select(ServiceListing).where(ServiceListing.owner_id == user.id)).all():
            if db.scalar(select(func.count()).where(ServiceBooking.listing_id == listing.id)):
                listing.status = "draft"
            else:
                photo_names += listing.photos or []
                db.execute(delete(Report).where(Report.place_id == listing.id))
                db.delete(listing)

        # bookings stay, without the names of the person and of the relatives they booked for
        db.execute(BookingRecord.__table__.update().where(BookingRecord.guest_id == user.id).values(for_name=None, for_phone=None))
        db.execute(ServiceBooking.__table__.update().where(ServiceBooking.guest_id == user.id).values(for_name=None, for_phone=None))
        for booking in db.scalars(select(ServiceBooking).where(ServiceBooking.guest_id == user.id)).all():  # the notes, flights and meeting places
            booking.details = {k: v for k, v in (booking.details or {}).items() if k not in ("note", "meeting", "flight")}

        from .notify import QueuedMessage

        db.execute(delete(QueuedMessage).where(QueuedMessage.to.in_([x for x in (user.email, user.phone) if x])))  # nothing more is sent to them (BE4-S8)
        user.email = f"deleted-{user.id}-{secrets.token_hex(4)}@deleted.invalid"
        user.name = "Deleted user"
        user.phone, user.phone_verified = None, False
        user.password_hash = hash_password(secrets.token_urlsafe(32))
        user.role = "guest"
        db.commit()
    remove_files(photo_names)
    remove_stored(medical_names)  # only now that no row points to them
    response.delete_cookie(COOKIE, path="/")
    return {"ok": True}
