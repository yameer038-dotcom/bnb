"""The doctor's side of medical reports (docs/medical-reports.md): who is a doctor of which clinic, and their answers.

A doctor is not a new user role. An admin makes a one-time link for a clinic and sends it to the clinic's
known number; whoever opens it while signed in becomes that clinic's doctor. An email address is never
enough, because sign-up does not prove who owns it. A doctor sees only
the trips of their clinics, without phone or email. An answer never changes the trip status.
Alerts hold the trip reference only, and go through the same machinery as medical_alerts.py.
"""

import hashlib
import logging
import secrets
from datetime import datetime, timedelta, timezone
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Response
from pydantic import BaseModel, Field
from sqlalchemy import DateTime, String, UniqueConstraint, delete, event, func, select
from sqlalchemy.orm import Mapped, Session, mapped_column

from ..auth import require_admin, require_user
from ..availability import accept_lock
from ..clock import syria_today
from ..db import Base, get_db
from ..limits import MAX_ROWS
from ..models import User
from ..ratelimit import require
from . import trust
from .medical_files import MedicalAccessLog, MedicalFile, log_access, trip_for
from .medical_trips import PROCEDURES, MedicalClinic, MedicalTrip

log = logging.getLogger("medical_review")

doctor_router = APIRouter(prefix="/api/medical", tags=["medical reports"])
admin_router = APIRouter(prefix="/api/admin/medical/doctors", dependencies=[Depends(require_admin)], tags=["medical reports"])

OPEN = ("requested", "confirmed")
_DELETED = "@deleted.invalid"  # how account_data.py marks a deleted account

_NEW_FILES = ("SYRIAbnb: New files on trip request {ref}. Sign in to read them.\n"
              "ملفات جديدة في طلب الرحلة {ref}. سجّل الدخول للاطلاع عليها.")
_ANSWERED = ("SYRIAbnb: There is a new answer on your trip request {ref}. Sign in to read it.\n"
             "هناك رد جديد على طلب رحلتك {ref}. سجّل الدخول لقراءته.")


class MedicalDoctor(Base):
    __tablename__ = "medical_doctors"
    __table_args__ = (UniqueConstraint("user_id", "clinic_id"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(index=True)
    clinic_id: Mapped[str] = mapped_column(index=True)


def _utc_now() -> datetime:
    return datetime.now(timezone.utc).replace(tzinfo=None)  # stored without a zone, so compared without one


class MedicalDoctorInvite(Base):
    """A link not used yet. Only the token's hash is kept, and the row goes when it is used."""

    __tablename__ = "medical_doctor_invites"

    id: Mapped[int] = mapped_column(primary_key=True)
    token_hash: Mapped[str] = mapped_column(String(64), unique=True)
    clinic_id: Mapped[str]
    name: Mapped[str] = mapped_column(String(80))  # who the admin sent it to
    created_at: Mapped[datetime] = mapped_column(DateTime, default=_utc_now)
    expires_at: Mapped[datetime] = mapped_column(DateTime)


class MedicalReview(Base):
    __tablename__ = "medical_reviews"

    id: Mapped[int] = mapped_column(primary_key=True)
    trip_reference: Mapped[str] = mapped_column(index=True)
    doctor_id: Mapped[int]  # the doctor's user id: it stays true when the assignment is removed
    decision: Mapped[str] = mapped_column(String(20))  # suitable, more_info, not_suitable
    note: Mapped[str] = mapped_column(String(1000), default="")
    price_estimate: Mapped[int | None]
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc))


def is_doctor_of(db: Session, user_id: int, clinic_id: str) -> bool:
    query = select(MedicalDoctor.id).where(MedicalDoctor.user_id == user_id, MedicalDoctor.clinic_id == clinic_id)
    return db.scalar(query.limit(1)) is not None


# Alerts


def _is_news(session: Session, reference: str, ids: list[str]) -> bool:
    """Whether the doctors are told of these new files: the first of the trip, or the first since they asked for more."""
    newest = session.scalar(select(MedicalReview).where(MedicalReview.trip_reference == reference).order_by(*_NEWEST).limit(1))
    if newest is not None and newest.decision == "more_info":  # once per question, whatever is deleted and added again
        return session.scalar(select(MedicalAccessLog.id).where(
            MedicalAccessLog.trip_reference == reference, MedicalAccessLog.action == "upload",
            MedicalAccessLog.at > newest.created_at, MedicalAccessLog.file_id.not_in(ids)).limit(1)) is None
    earlier = session.scalar(select(MedicalFile.id).where(MedicalFile.trip_reference == reference, MedicalFile.id.not_in(ids)).limit(1))
    # A deleted file was an earlier upload: deleting and adding again must not alert again.
    removed = session.scalar(select(MedicalAccessLog.id).where(MedicalAccessLog.trip_reference == reference,
                                                              MedicalAccessLog.action == "delete").limit(1))
    return earlier is None and removed is None


@event.listens_for(Session, "after_flush")
def _new_files(session: Session, _context) -> None:
    """Tell the clinic's doctors of files they wait for. trust.py's listeners save and send what is put in `trust_alerts`."""
    try:
        new = [obj for obj in session.new if isinstance(obj, MedicalFile)]
        for reference in {f.trip_reference for f in new}:
            ids = [f.id for f in new if f.trip_reference == reference]
            trip = session.get(MedicalTrip, reference)
            if trip is None or not _is_news(session, reference, ids):
                continue
            doctors = session.scalars(select(User).join(MedicalDoctor, MedicalDoctor.user_id == User.id)
                                      .where(MedicalDoctor.clinic_id == trip.clinic_id, User.id != trip.user_id).order_by(User.id)).all()
            text = _NEW_FILES.format(ref=reference)
            alerts = [(*trust._contact(d), text) for d in doctors if not d.email.endswith(_DELETED)]
            if not alerts:
                log.warning("files were added to a trip but its clinic has no doctor to tell")
            session.info.setdefault("trust_alerts", []).extend(alerts)
    except Exception:  # an alert never breaks what it is about
        log.exception("could not prepare a new files alert")


def _answer_alert(db: Session, trip: MedicalTrip) -> tuple[str, str, str] | None:
    try:
        patient = db.get(User, trip.user_id)
        if patient is None or patient.email.endswith(_DELETED):
            return None
        return (*trust._contact(patient), _ANSWERED.format(ref=trip.reference))
    except Exception:
        log.exception("could not prepare an answer alert")
        return None


# Reviews


class ReviewIn(BaseModel):
    decision: Literal["suitable", "more_info", "not_suitable"]
    note: str = Field("", max_length=1000)
    price_estimate: int | None = Field(None, ge=1, le=100_000, strict=True)
    # The files on the doctor's screen. One added since must be looked at before the answer counts as an answer to it. A page from
    # before this was sent (or one that could not load the files) says none.
    seen_files: list[str] = Field(default_factory=list, max_length=200)


def _review_out(row: MedicalReview) -> dict:
    """What anyone reading a review gets: never who wrote it."""
    return {"decision": row.decision, "note": row.note, "price_estimate": row.price_estimate,
            "created_at": row.created_at.replace(tzinfo=timezone.utc)}


_NEWEST = (MedicalReview.created_at.desc(), MedicalReview.id.desc())


def _file_since(db: Session, review: MedicalReview) -> bool:
    query = select(MedicalFile.id).where(MedicalFile.trip_reference == review.trip_reference, MedicalFile.created_at > review.created_at)
    return db.scalar(query.limit(1)) is not None


@doctor_router.get("/trips/{reference}/reviews")
def reviews(reference: str, response: Response, db: Session = Depends(get_db), user: User = Depends(require_user)):
    trip_for(db, user, reference)
    response.headers["Cache-Control"] = "no-store"
    query = select(MedicalReview).where(MedicalReview.trip_reference == reference).order_by(*_NEWEST)
    out = [_review_out(r) for r in db.scalars(query.limit(MAX_ROWS))]
    log_access(db, user, reference, "view")
    db.commit()
    return out


@doctor_router.post("/trips/{reference}/reviews", status_code=201)
def add_review(reference: str, body: ReviewIn, db: Session = Depends(get_db), user: User = Depends(require_user)):
    trip, _role = trip_for(db, user, reference)

    def may_answer(trip: MedicalTrip) -> None:
        if trip.user_id == user.id or not is_doctor_of(db, user.id, trip.clinic_id):  # nobody answers their own trip
            raise HTTPException(403, "not_a_doctor")
        if trip.status not in OPEN or trip.end_date < syria_today():
            raise HTTPException(409, "trip_closed")

    may_answer(trip)
    require("medical_review", user, per_user=60)
    with accept_lock:  # the last check and the save together; account deletion holds the same lock
        db.refresh(user)
        if user.email.endswith(_DELETED):
            raise HTTPException(401, "sign_in")
        trip = db.get(MedicalTrip, reference, populate_existing=True)  # deleted or cancelled meanwhile?
        if trip is None:
            raise HTTPException(404, "request_not_found")
        may_answer(trip)
        files = db.scalars(select(MedicalFile.id).where(MedicalFile.trip_reference == reference))
        if set(files) - set(body.seen_files):
            raise HTTPException(409, "new_files")
        note = body.note.strip()
        last = db.scalar(select(MedicalReview).where(MedicalReview.trip_reference == reference).order_by(*_NEWEST).limit(1))
        if (last is not None and (last.doctor_id, last.decision, last.note, last.price_estimate)
                == (user.id, body.decision, note, body.price_estimate) and not _file_since(db, last)):
            return _review_out(last)  # sent twice: nothing new to save or to tell
        alert = _answer_alert(db, trip)  # before the adds: a query now would flush them ahead of the alert
        row = MedicalReview(trip_reference=reference, doctor_id=user.id, decision=body.decision, note=note,
                            price_estimate=body.price_estimate)
        if alert:
            db.info.setdefault("trust_alerts", []).append(alert)
        db.add(row)
        log_access(db, user, reference, "review")
        db.commit()
        return _review_out(row)


# The doctor's screen


def _clinics_of(db: Session, user: User) -> list[MedicalClinic]:
    query = (select(MedicalClinic).join(MedicalDoctor, MedicalDoctor.clinic_id == MedicalClinic.id)
             .where(MedicalDoctor.user_id == user.id).order_by(MedicalClinic.id))
    return list(db.scalars(query.limit(MAX_ROWS)))


@doctor_router.get("/doctor/me")
def me(db: Session = Depends(get_db), user: User = Depends(require_user)):
    return {"clinics": [{"id": c.id, "name": c.name} for c in _clinics_of(db, user)]}


@doctor_router.get("/doctor/trips")
def doctor_trips(response: Response, db: Session = Depends(get_db), user: User = Depends(require_user)):
    """The open trips of the doctor's clinics, the nearest first. No phone or email; empty for everyone else."""
    response.headers["Cache-Control"] = "no-store"
    clinics = {c.id: c for c in _clinics_of(db, user)}
    if not clinics:
        return []
    trips = db.scalars(select(MedicalTrip).where(
        MedicalTrip.clinic_id.in_(clinics), MedicalTrip.status.in_(OPEN), MedicalTrip.end_date >= syria_today(),
        MedicalTrip.user_id != user.id,  # their own trip: they could not answer it
    ).order_by(MedicalTrip.start_date, MedicalTrip.created_at).limit(MAX_ROWS)).all()
    references = [t.reference for t in trips]
    files = dict(db.execute(select(MedicalFile.trip_reference, func.count()).where(MedicalFile.trip_reference.in_(references))
                            .group_by(MedicalFile.trip_reference)).all())
    current: dict[str, MedicalReview] = {}
    for row in db.scalars(select(MedicalReview).where(MedicalReview.trip_reference.in_(references)).order_by(*_NEWEST)):
        current.setdefault(row.trip_reference, row)
    latest = dict(db.execute(select(MedicalFile.trip_reference, func.max(MedicalFile.created_at))
                             .where(MedicalFile.trip_reference.in_(references)).group_by(MedicalFile.trip_reference)).all())

    def awaiting(reference: str) -> bool:
        """No answer yet, or a file the answer has not seen."""
        if reference not in current:
            return True
        return reference in latest and latest[reference] > current[reference].created_at

    names = dict(db.execute(select(User.id, User.name).where(User.id.in_([t.user_id for t in trips]))).all())
    out = [{
        "reference": t.reference, "status": t.status, "procedure": t.procedure,
        "procedure_name": PROCEDURES.get(t.procedure, {}),
        "clinic_name": t.package.get("clinic_name") or clinics[t.clinic_id].name,
        "start": t.start_date, "end": t.end_date, "guests": t.guests, "patient_name": names.get(t.user_id),
        "files": files.get(t.reference, 0),
        "review": _review_out(current[t.reference]) if t.reference in current else None,
        "awaiting": awaiting(t.reference), "asked": t.package.get("asked", []),
    } for t in trips]
    for reference in references:  # names and file counts were shown: each trip goes in the access log
        log_access(db, user, reference, "view")
    db.commit()
    return out


# Admin: who is a doctor


def _doctor_out(row: MedicalDoctor, user: User, clinic: MedicalClinic | None) -> dict:
    return {"id": row.id, "email": user.email, "name": user.name, "clinic_id": row.clinic_id,
            "clinic_name": clinic.name if clinic else {}}


@admin_router.get("")
def doctors(db: Session = Depends(get_db)):
    query = (select(MedicalDoctor, User, MedicalClinic).join(User, User.id == MedicalDoctor.user_id)
             .outerjoin(MedicalClinic, MedicalClinic.id == MedicalDoctor.clinic_id)
             .where(~User.email.endswith(_DELETED)).order_by(MedicalDoctor.id.desc()))
    return [_doctor_out(*row) for row in db.execute(query.limit(MAX_ROWS))]


# Invite links


INVITE_DAYS = 3


class InviteIn(BaseModel):
    clinic_id: str = Field(max_length=80)
    name: str = Field(min_length=1, max_length=80)


class TokenIn(BaseModel):
    token: str = Field(max_length=100)  # in the body, never the address: addresses are logged


def _hash(token: str) -> str:
    return hashlib.sha256(token.encode("utf-8", "replace")).hexdigest()


def _invite_out(row: MedicalDoctorInvite, clinic: MedicalClinic | None) -> dict:
    return {"id": row.id, "name": row.name, "clinic_id": row.clinic_id, "clinic_name": clinic.name if clinic else {},
            "expires_at": row.expires_at.replace(tzinfo=timezone.utc)}


@admin_router.get("/invites")
def invites(db: Session = Depends(get_db)):
    """Links that still work. The links themselves cannot be shown again."""
    query = (select(MedicalDoctorInvite, MedicalClinic)
             .outerjoin(MedicalClinic, MedicalClinic.id == MedicalDoctorInvite.clinic_id)
             .where(MedicalDoctorInvite.expires_at > _utc_now()).order_by(MedicalDoctorInvite.id.desc()))
    return [_invite_out(*row) for row in db.execute(query.limit(MAX_ROWS))]


@admin_router.post("/invites", status_code=201)
def make_invite(body: InviteIn, db: Session = Depends(get_db)):
    name = body.name.strip()
    if not name:
        raise HTTPException(422, "invalid")
    clinic = db.get(MedicalClinic, body.clinic_id)
    if clinic is None:
        raise HTTPException(404, "clinic_not_found")
    db.execute(delete(MedicalDoctorInvite).where(MedicalDoctorInvite.expires_at <= _utc_now()))
    token = secrets.token_urlsafe(32)
    row = MedicalDoctorInvite(token_hash=_hash(token), clinic_id=clinic.id, name=name,
                              expires_at=_utc_now() + timedelta(days=INVITE_DAYS))
    db.add(row)
    db.commit()
    return {**_invite_out(row, clinic), "token": token}  # the only time the token is shown


@admin_router.delete("/invites/{invite_id}", status_code=204)
def withdraw_invite(invite_id: int, db: Session = Depends(get_db)):
    row = db.get(MedicalDoctorInvite, invite_id)
    if row is None:
        raise HTTPException(404, "invite_invalid")
    db.delete(row)
    db.commit()


def _live_invite(db: Session, token: str) -> MedicalDoctorInvite:
    row = db.scalar(select(MedicalDoctorInvite).where(MedicalDoctorInvite.token_hash == _hash(token),
                                                      MedicalDoctorInvite.expires_at > _utc_now()))
    if row is None:  # used, withdrawn, expired or made up: the same answer for all
        raise HTTPException(404, "invite_invalid")
    return row


@doctor_router.post("/doctor/invite")
def read_invite(body: TokenIn, user: User = Depends(require_user), db: Session = Depends(get_db)):
    require("medical_invite", user, per_user=20, per_ip=40)
    row = _live_invite(db, body.token)
    clinic = db.get(MedicalClinic, row.clinic_id)
    return {"clinic_name": clinic.name if clinic else {}}


@doctor_router.post("/doctor/invite/accept")
def accept_invite(body: TokenIn, user: User = Depends(require_user), db: Session = Depends(get_db)):
    require("medical_invite", user, per_user=20, per_ip=40)
    with accept_lock:
        row = _live_invite(db, body.token)
        clinic_id = row.clinic_id
        # Deleting is the claim: of two people with the same link, one gets a row count of 1.
        if db.execute(delete(MedicalDoctorInvite).where(MedicalDoctorInvite.id == row.id)).rowcount != 1:
            raise HTTPException(404, "invite_invalid")
        if not is_doctor_of(db, user.id, clinic_id):
            db.add(MedicalDoctor(user_id=user.id, clinic_id=clinic_id))
        db.commit()
    clinic = db.get(MedicalClinic, clinic_id)
    return {"clinic_name": clinic.name if clinic else {}}


@admin_router.delete("/{doctor_id}", status_code=204)
def remove_doctor(doctor_id: int, db: Session = Depends(get_db)):
    row = db.get(MedicalDoctor, doctor_id)
    if row is None:
        raise HTTPException(404, "not_a_doctor")
    db.delete(row)
    db.commit()


router = APIRouter()  # app/features loads the one called `router`
router.include_router(doctor_router)
router.include_router(admin_router)
