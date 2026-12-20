"""Trust: phone verification, password reset, login protection and booking alerts.

- Codes are 6 digits, stored only as a salted hash, tried at most 5 times. Only the
  newest code of a kind counts. Phone codes last 10 minutes, reset codes 15.
- At most 3 phone codes per phone number per hour, and 3 reset codes per email.
- Failed logins are kept in the database (`login_failures`), so the limit holds across
  server restarts and several server processes. app/auth.py check_login calls
  `guard_login` and `record_login`.
- Alerts go out after a booking request is saved or answered. They are found with
  SQLAlchemy session events, so the booking and request code needs no changes, and
  they are sent only once the change is committed.
"""

import logging
import re
import secrets
import threading
from datetime import datetime, timedelta
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Response
from pydantic import BaseModel, Field
from sqlalchemy import DateTime, ForeignKey, String, event, func, select
from sqlalchemy.orm import Mapped, Session, attributes, mapped_column

from ..auth import COOKIE, hash_password, require_user, verify_password
from ..db import Base, get_db
from ..models import AuthSession, BookingRecord, Place, User
from ..ratelimit import current_ip
from . import notify

PHONE_CODE_MINUTES = 10
RESET_CODE_MINUTES = 15
MAX_TRIES = 5
CODES_PER_HOUR = 3
LOGIN_FAILURES = 5
LOGIN_FAILURES_ANYWHERE = 20
LOGIN_FAILURES_PER_IP = 30
LOGIN_WINDOW = timedelta(minutes=15)

log = logging.getLogger("trust")

router = APIRouter(prefix="/api")


class OneTimeCode(Base):
    __tablename__ = "one_time_codes"

    id: Mapped[int] = mapped_column(primary_key=True)
    purpose: Mapped[str] = mapped_column(String(8))  # phone or reset
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    target: Mapped[str] = mapped_column(String(254), index=True)  # the phone or email it was sent to
    code_hash: Mapped[str] = mapped_column(String(200))
    created_at: Mapped[datetime] = mapped_column(DateTime, index=True)
    expires_at: Mapped[datetime] = mapped_column(DateTime)
    tries: Mapped[int] = mapped_column(default=0)
    used: Mapped[bool] = mapped_column(default=False)


class LoginFailure(Base):
    __tablename__ = "login_failures"

    id: Mapped[int] = mapped_column(primary_key=True)
    email: Mapped[str] = mapped_column(String(254), index=True)
    at: Mapped[datetime] = mapped_column(DateTime, index=True)
    ip: Mapped[str | None] = mapped_column(String(45), index=True)


now = AuthSession.now  # naive UTC, as SQLite gives it back


# Phone numbers

_ASCII_DIGITS = {**{0x660 + i: ord("0") + i for i in range(10)}, **{0x6F0 + i: ord("0") + i for i in range(10)}}


def normalize_phone(raw: str) -> str | None:
    """E.164 form (+9639xxxxxxxx), or None. Local Syrian 09xxxxxxxx becomes +9639xxxxxxxx."""
    text = re.sub(r"[\s\-().]", "", raw or "")
    text = text.translate(_ASCII_DIGITS)  # Arabic-keyboard digits (٠-٩, ۰-۹) become 0-9
    if text.startswith("00"):
        text = "+" + text[2:]
    elif re.fullmatch(r"09[0-9]{8}", text):
        text = "+963" + text[1:]
    elif re.fullmatch(r"9639[0-9]{8}", text):
        text = "+" + text
    if not re.fullmatch(r"\+[1-9][0-9]{7,14}", text):
        return None
    if text.startswith("+963") and not re.fullmatch(r"\+9639[0-9]{8}", text):
        return None  # Syrian numbers must be mobile numbers
    return text


# Codes

def _recent_codes(db: Session, purpose: str, target: str) -> int:
    since = now() - timedelta(hours=1)
    return db.scalar(select(func.count()).where(
        OneTimeCode.purpose == purpose, OneTimeCode.target == target, OneTimeCode.created_at > since))


def _new_code(db: Session, user: User, purpose: str, target: str, minutes: int) -> str:
    """Store a new code (replacing older ones of this kind) and return it."""
    for old in db.scalars(select(OneTimeCode).where(
            OneTimeCode.user_id == user.id, OneTimeCode.purpose == purpose, OneTimeCode.used.is_(False))):
        old.used = True
    code = f"{secrets.randbelow(10**6):06d}"
    db.add(OneTimeCode(purpose=purpose, user_id=user.id, target=target, code_hash=hash_password(code),
                       created_at=now(), expires_at=now() + timedelta(minutes=minutes)))
    db.commit()
    return code


def _check_code(db: Session, user: User, purpose: str, target: str, code: str) -> str | None:
    """None when the code is right (it is then used up), else an error code."""
    row = db.scalars(select(OneTimeCode).where(
        OneTimeCode.user_id == user.id, OneTimeCode.purpose == purpose, OneTimeCode.used.is_(False))
        .order_by(OneTimeCode.id.desc())).first()
    if row is None or row.target != target:
        return "no_code"
    if row.tries >= MAX_TRIES:
        return "too_many_tries"
    if row.expires_at <= now():
        return "code_expired"
    if not verify_password(code.strip(), row.code_hash):
        row.tries += 1
        db.commit()
        return "bad_code"
    row.used = True
    db.commit()
    return None


def _contact(user: User) -> tuple[str, str]:
    """WhatsApp when the phone is verified, else email."""
    if user.phone_verified and user.phone:
        return "whatsapp", user.phone
    return "email", user.email


# Account and phone

class AccountOut(BaseModel):
    name: str
    email: str
    role: str
    phone: str | None
    phone_verified: bool


def _account(user: User) -> AccountOut:
    return AccountOut(name=user.name, email=user.email, role=user.role, phone=user.phone,
                      phone_verified=bool(user.phone_verified))


class PhoneIn(BaseModel):
    phone: str = Field(max_length=40)


class CodeRequest(BaseModel):
    channel: Literal["whatsapp", "sms"] = "whatsapp"


class CodeIn(BaseModel):
    code: str = Field(max_length=12)


def _taken(db: Session, user: User, phone: str) -> bool:
    return db.scalar(select(func.count()).where(
        User.phone == phone, User.phone_verified.is_(True), User.id != user.id)) > 0


@router.get("/account", response_model=AccountOut)
def get_account(user: User = Depends(require_user)):
    return _account(user)


@router.put("/account/phone", response_model=AccountOut)
def set_phone(body: PhoneIn, db: Session = Depends(get_db), user: User = Depends(require_user)):
    phone = normalize_phone(body.phone)
    if phone is None:
        raise HTTPException(400, "bad_phone")
    if phone != user.phone:
        if _taken(db, user, phone):
            raise HTTPException(409, "phone_taken")
        user.phone, user.phone_verified = phone, False
        from .verification import recheck

        recheck(db, user.id, "phone_changed")  # a verified host's new number is checked again
        db.commit()
    return _account(user)


@router.post("/account/phone/code")
def send_phone_code(body: CodeRequest, db: Session = Depends(get_db), user: User = Depends(require_user)):
    if not user.phone:
        raise HTTPException(400, "no_phone")
    if user.phone_verified:
        raise HTTPException(409, "already_verified")
    if _recent_codes(db, "phone", user.phone) >= CODES_PER_HOUR:
        raise HTTPException(429, "too_many_codes")
    code = _new_code(db, user, "phone", user.phone, PHONE_CODE_MINUTES)
    try:
        notify.send(body.channel, user.phone,
                    f"SYRIAbnb code: {code}. It expires in {PHONE_CODE_MINUTES} minutes.\n"
                    f"رمز SYRIAbnb: {code}. ينتهي خلال {PHONE_CODE_MINUTES} دقائق.")
    except Exception:
        log.exception("could not send a phone code")
        raise HTTPException(503, "cannot_send")  # try the other channel, or later
    return {"sent": True, "channel": body.channel}


@router.post("/account/phone/verify", response_model=AccountOut)
def verify_phone(body: CodeIn, db: Session = Depends(get_db), user: User = Depends(require_user)):
    if user.phone_verified:
        return _account(user)
    error = _check_code(db, user, "phone", user.phone, body.code) if user.phone else "no_code"
    if error:
        raise HTTPException(400, error)
    if _taken(db, user, user.phone):
        raise HTTPException(409, "phone_taken")
    user.phone_verified = True
    db.commit()
    return _account(user)


# Password reset

class ForgotIn(BaseModel):
    email: str = Field(max_length=254)


class ResetIn(ForgotIn):
    code: str = Field(max_length=12)
    password: str = Field(min_length=8, max_length=200)


def _find(db: Session, email: str) -> User | None:
    return db.query(User).filter(User.email == email.strip().lower()).one_or_none()


# Hashed against when there is no account, so both cases take about the same time.
_DUMMY = hash_password("000000")


@router.post("/auth/forgot")
def forgot_password(body: ForgotIn, db: Session = Depends(get_db)):
    """Always the same answer, so nobody learns which emails have accounts."""
    user = _find(db, body.email)
    if user and _recent_codes(db, "reset", user.email) < CODES_PER_HOUR:
        code = _new_code(db, user, "reset", user.email, RESET_CODE_MINUTES)
        text = (f"SYRIAbnb password reset code: {code}. It expires in {RESET_CODE_MINUTES} minutes. "
                f"If you did not ask for it, ignore this message.\n"
                f"رمز إعادة تعيين كلمة المرور في SYRIAbnb: {code}. ينتهي خلال {RESET_CODE_MINUTES} دقيقة. "
                f"إذا لم تطلبه فتجاهل هذه الرسالة.")
        for channel, to in (("email", user.email), ("whatsapp", user.phone if user.phone_verified else None)):
            try:
                notify.send(channel, to, text)
            except Exception:  # the answer is the same whatever happens, so nobody learns which emails exist
                log.exception("could not send a reset code")
    else:
        verify_password("000000", _DUMMY)
    return {"ok": True}


@router.post("/auth/reset")
def reset_password(body: ResetIn, response: Response, db: Session = Depends(get_db)):
    """Set a new password with a reset code, and sign out everywhere."""
    user = _find(db, body.email)
    if user is None:
        verify_password(body.code, _DUMMY)
        raise HTTPException(400, "bad_code")
    if _check_code(db, user, "reset", user.email, body.code):
        raise HTTPException(400, "bad_code")  # one answer for every failure, as for unknown emails
    user.password_hash = hash_password(body.password)
    db.query(AuthSession).filter(AuthSession.user_id == user.id).delete()
    db.query(LoginFailure).filter(LoginFailure.email == user.email).delete()
    db.commit()
    response.delete_cookie(COOKIE, path="/")
    return {"ok": True}


# Login protection (called from app/auth.py check_login)

def guard_login(db: Session, email: str) -> None:
    """Three limits, so that a stranger cannot lock the owner out and a script cannot guess in bulk:
    5 failures for one email from one address, 20 for one email from anywhere (a spread-out attack on
    one person), and 30 failures an hour from one address on any email (password spraying)."""
    ip = current_ip.get()
    since = now() - LOGIN_WINDOW
    count = lambda *where: db.scalar(select(func.count()).where(LoginFailure.at > since, *where))  # noqa: E731
    if (count(LoginFailure.email == email, LoginFailure.ip == ip) >= LOGIN_FAILURES
            or count(LoginFailure.email == email) >= LOGIN_FAILURES_ANYWHERE
            or db.scalar(select(func.count()).where(LoginFailure.ip == ip, LoginFailure.at > now() - timedelta(hours=1))) >= LOGIN_FAILURES_PER_IP):
        raise HTTPException(429, "too_many_attempts")


def record_login(db: Session, email: str, ok: bool) -> None:
    if ok:
        db.query(LoginFailure).filter(LoginFailure.email == email).delete()
    else:
        db.query(LoginFailure).filter(LoginFailure.at <= now() - LOGIN_WINDOW).delete()
        db.add(LoginFailure(email=email, at=now(), ip=current_ip.get()))
    db.commit()


# Alerts about booking requests


def _names(place: Place) -> tuple[str, str]:
    en = place.name.get("en") or next((v for v in place.name.values() if v), place.id)
    return en, place.name.get("ar") or en


def _request_alert(db: Session, booking: BookingRecord) -> tuple[str, str, str] | None:
    place = db.get(Place, booking.place_id)
    host = db.get(User, place.owner_id) if place and place.owner_id else None
    if host is None:
        return None
    en, ar = _names(place)
    ref = booking.reference
    text = (f"SYRIAbnb: New booking request {ref} for {en}, {booking.check_in} to {booking.check_out}, "
            f"{booking.guests} guests. Open your requests to answer.\n"
            f"طلب حجز جديد {ref} في {ar}، من {booking.check_in} إلى {booking.check_out}، "
            f"عدد الضيوف {booking.guests}. افتح الطلبات للرد.")
    return (*_contact(host), text)


def _answer_alert(db: Session, booking: BookingRecord) -> tuple[str, str, str] | None:
    guest = db.get(User, booking.guest_id) if booking.guest_id else None
    place = db.get(Place, booking.place_id)
    if guest is None or place is None:
        return None
    en, ar = _names(place)
    ref = booking.reference
    if booking.status == "accepted":
        text = (f"SYRIAbnb: Your booking request {ref} for {en} was accepted.\n"
                f"تم قبول طلب الحجز {ref} في {ar}.")
    else:
        text = (f"SYRIAbnb: Sorry, your booking request {ref} for {en} was declined.\n"
                f"نعتذر، تم رفض طلب الحجز {ref} في {ar}.")
    return (*_contact(guest), text)


@event.listens_for(Session, "after_flush")
def _collect_alerts(session: Session, _context) -> None:
    """Work out what to tell whom. An alert is never allowed to break the booking it is about (OPS-03)."""
    alerts = session.info.setdefault("trust_alerts", [])
    try:
        for obj in session.new:
            if isinstance(obj, BookingRecord) and obj.status == "pending":
                alerts.append(_request_alert(session, obj))
        for obj in session.dirty:
            if isinstance(obj, BookingRecord) and obj.status in ("accepted", "declined"):
                if attributes.get_history(obj, "status").deleted == ["pending"]:
                    alerts.append(_answer_alert(session, obj))
    except Exception:
        log.exception("could not prepare a booking alert")


def _deliver(alerts: list) -> None:
    """The log backend: written at once. A failed alert is logged, never raised (the booking is already saved)."""
    for alert in alerts:
        if not alert:
            continue
        try:
            notify.send(*alert)
        except Exception:
            log.exception("could not send a booking alert")


def _queue(alerts: list) -> None:
    """A real provider: save the alerts first (a restart or an outage then loses nothing), then try to send."""
    from ..db import SessionLocal

    try:
        with SessionLocal() as db:
            for alert in alerts:
                if alert:
                    notify.enqueue(db, *alert)
            db.commit()
            notify.deliver_due(db)
    except Exception:
        log.exception("could not queue booking alerts")


@event.listens_for(Session, "after_commit")
def _send_alerts(session: Session) -> None:
    alerts = session.info.pop("trust_alerts", [])
    if not alerts:
        return
    if notify.backend() == "log":
        _deliver(alerts)  # only writes to the log, instantly
    else:  # a real provider can be slow: the guest must not wait for it
        threading.Thread(target=_queue, args=(alerts,), daemon=True).start()


@event.listens_for(Session, "after_rollback")
def _drop_alerts(session: Session) -> None:
    session.info.pop("trust_alerts", None)
