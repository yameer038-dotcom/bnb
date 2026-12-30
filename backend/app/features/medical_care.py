"""What surrounds a treatment: the written quote, the take-home record, follow-ups, complaints and reviews.

- Quote: written by the clinic's doctor or an admin. It never changes: a correction is a new version, and the patient
  accepts the newest one before its date. Its total is what the lines add up to.
- Record: what was done and with which materials (maker and lot), for the dentist or doctor at home. Also never edited:
  a correction is a new version.
- Follow-ups: the patient writes at one week and 1, 3, 6 and 12 months; the clinic's doctor answers.
- Complaint: answered by an admin within COMPLAINT_DAYS.
- Review: only from a patient whose treatment trip is over. An average is shown only when there are MIN_FOR_AVERAGE.

Nothing here judges symptoms. Access is the trip's: the patient, a doctor of its clinic (until DOCTOR_DAYS after the
trip, to write the record and answer follow-ups) and admins; everyone else gets "no such trip".
"""

from datetime import date, datetime, timedelta, timezone
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import JSON, DateTime, UniqueConstraint, func, select
from sqlalchemy.orm import Mapped, Session, mapped_column

from ..auth import require_admin, require_user
from ..clock import syria_today
from ..db import Base, get_db
from ..limits import MAX_ROWS
from ..models import User
from ..ratelimit import require
from .medical_files import log_access
from .medical_review import MedicalDoctor, is_doctor_of
from .medical_trips import PROCEDURES, MedicalClinic, MedicalTrip

DOCTOR_DAYS = 400  # follow-ups run to twelve months
MILESTONES = {"week1": 7, "month1": 30, "month3": 91, "month6": 182, "month12": 365}
COMPLAINT_DAYS = 5
MIN_FOR_AVERAGE = 5

guest_router = APIRouter(prefix="/api/medical", tags=["medical care"])
admin_router = APIRouter(prefix="/api/admin/medical/complaints", dependencies=[Depends(require_admin)], tags=["medical care"])


def _now() -> datetime:
    return datetime.now(timezone.utc)


class MedicalQuote(Base):
    __tablename__ = "medical_quotes"
    __table_args__ = (UniqueConstraint("trip_reference", "version"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    trip_reference: Mapped[str] = mapped_column(index=True)
    version: Mapped[int]
    lines: Mapped[list] = mapped_column(JSON)  # [{"label", "amount"}], US dollars
    total: Mapped[int]
    included: Mapped[str] = mapped_column(default="")
    excluded: Mapped[str] = mapped_column(default="")
    complications: Mapped[str]  # what happens, and who pays, if something goes wrong
    valid_until: Mapped[date]
    issued_by: Mapped[int]
    issued_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_now)
    accepted_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), default=None)


class MedicalRecord(Base):
    __tablename__ = "medical_records"
    __table_args__ = (UniqueConstraint("trip_reference", "version"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    trip_reference: Mapped[str] = mapped_column(index=True)
    version: Mapped[int]
    content: Mapped[dict] = mapped_column(JSON)
    written_by: Mapped[int]
    written_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_now)


class MedicalFollowUp(Base):
    __tablename__ = "medical_follow_ups"
    __table_args__ = (UniqueConstraint("trip_reference", "milestone"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    trip_reference: Mapped[str] = mapped_column(index=True)
    milestone: Mapped[str]
    note: Mapped[str]
    sent_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_now)
    reply: Mapped[str] = mapped_column(default="")
    replied_by: Mapped[int | None] = mapped_column(default=None)


class MedicalComplaint(Base):
    __tablename__ = "medical_complaints"

    id: Mapped[int] = mapped_column(primary_key=True)
    trip_reference: Mapped[str] = mapped_column(index=True)
    text: Mapped[str]
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_now)
    due_on: Mapped[date]
    reply: Mapped[str] = mapped_column(default="")
    status: Mapped[str] = mapped_column(default="open")  # open, answered


class MedicalTripReview(Base):
    __tablename__ = "medical_trip_reviews"

    id: Mapped[int] = mapped_column(primary_key=True)
    trip_reference: Mapped[str] = mapped_column(unique=True)
    clinic_id: Mapped[str] = mapped_column(index=True)
    stars: Mapped[int]
    text: Mapped[str] = mapped_column(default="")
    created_on: Mapped[date]


# Who may see a trip's care


def _trip(db: Session, user: User, reference: str) -> tuple[MedicalTrip, str]:
    trip = db.get(MedicalTrip, reference)
    if trip is not None:
        if trip.user_id == user.id:
            return trip, "patient"
        if trip.status in ("requested", "confirmed") and syria_today() <= trip.end_date + timedelta(days=DOCTOR_DAYS) and is_doctor_of(db, user.id, trip.clinic_id):
            return trip, "doctor"
        if user.role == "admin":
            return trip, "admin"
    raise HTTPException(404, "request_not_found")


def _only(role: str, *allowed: str) -> None:
    if role not in allowed:
        raise HTTPException(403, "not_allowed")


def _latest(db: Session, model, reference: str):
    return db.scalar(select(model).where(model.trip_reference == reference).order_by(model.version.desc()).limit(1))


def _quote_out(q: MedicalQuote | None) -> dict | None:
    if q is None:
        return None
    return {"version": q.version, "lines": q.lines, "total": q.total, "included": q.included, "excluded": q.excluded, "complications": q.complications,
            "valid_until": q.valid_until, "accepted": q.accepted_at is not None, "expired": q.accepted_at is None and q.valid_until < syria_today()}


def _record_out(r: MedicalRecord | None) -> dict | None:
    return None if r is None else {**r.content, "version": r.version, "written_on": r.written_at.date()}


def milestones(db: Session, trip: MedicalTrip) -> list[dict]:
    sent = {f.milestone: f for f in db.scalars(select(MedicalFollowUp).where(MedicalFollowUp.trip_reference == trip.reference))}
    today = syria_today()
    out = []
    for key, days in MILESTONES.items():
        due, row = trip.end_date + timedelta(days=days), sent.get(key)
        out.append({"milestone": key, "due": due, "open": today >= due and row is None, "note": row.note if row else "", "reply": row.reply if row else ""})
    return out


@guest_router.get("/trips/{reference}/care")
def care(reference: str, db: Session = Depends(get_db), user: User = Depends(require_user)):
    trip, role = _trip(db, user, reference)
    complaints = db.scalars(select(MedicalComplaint).where(MedicalComplaint.trip_reference == reference).order_by(MedicalComplaint.id)).all()
    review = db.scalar(select(MedicalTripReview).where(MedicalTripReview.trip_reference == reference))
    over = trip.status == "confirmed" and trip.end_date < syria_today()
    from .medical_reminders import needs_documents

    documents = needs_documents(db, trip)
    log_access(db, user, reference, "view")
    db.commit()
    return {
        "documents": documents,
        "role": role, "quote": _quote_out(_latest(db, MedicalQuote, reference)), "record": _record_out(_latest(db, MedicalRecord, reference)),
        "follow_ups": milestones(db, trip) if trip.status == "confirmed" else [],
        "complaints": [{"text": c.text, "reply": c.reply, "status": c.status, "due_on": c.due_on} for c in complaints] if role != "doctor" else [],
        "review": {"stars": review.stars, "text": review.text} if review else None, "may_review": role == "patient" and over and review is None,
    }


# Quote


class Line(BaseModel):
    label: str = Field(min_length=1, max_length=120)
    amount: int = Field(ge=0, le=100_000, strict=True)


class QuoteIn(BaseModel):
    lines: list[Line] = Field(min_length=1, max_length=30)
    included: str = Field("", max_length=1000)
    excluded: str = Field("", max_length=1000)
    complications: str = Field(min_length=10, max_length=1500)
    valid_until: date


def _alert(db: Session, trip: MedicalTrip) -> None:
    from .medical_review import _answer_alert  # the same "there is an answer on your trip" message

    alert = _answer_alert(db, trip)
    if alert:
        db.info.setdefault("trust_alerts", []).append(alert)


@guest_router.post("/trips/{reference}/quotes", status_code=201)
def write_quote(reference: str, body: QuoteIn, db: Session = Depends(get_db), user: User = Depends(require_user)):
    trip, role = _trip(db, user, reference)
    _only(role, "doctor", "admin")
    if trip.status not in ("requested", "confirmed") or trip.end_date < syria_today():
        raise HTTPException(409, "trip_closed")
    if not syria_today() <= body.valid_until <= syria_today() + timedelta(days=365) or len(body.complications.strip()) < 10:
        raise HTTPException(422, "bad_quote")
    require("medical_quote", user, per_user=60)
    last = _latest(db, MedicalQuote, reference)
    _alert(db, trip)
    quote = MedicalQuote(trip_reference=reference, version=(last.version if last else 0) + 1, lines=[line.model_dump() for line in body.lines],
                         total=sum(line.amount for line in body.lines), included=body.included.strip(), excluded=body.excluded.strip(),
                         complications=body.complications.strip(), valid_until=body.valid_until, issued_by=user.id)
    db.add(quote)
    log_access(db, user, reference, "quote")
    db.commit()
    return _quote_out(quote)


class Accept(BaseModel):
    version: int


@guest_router.post("/trips/{reference}/quotes/accept")
def accept_quote(reference: str, body: Accept, db: Session = Depends(get_db), user: User = Depends(require_user)):
    trip, role = _trip(db, user, reference)
    _only(role, "patient")
    quote = _latest(db, MedicalQuote, reference)
    if quote is None or quote.version != body.version:  # a newer one has come: read that one first
        raise HTTPException(409, "quote_changed")
    if quote.accepted_at is None:
        if quote.valid_until < syria_today() or trip.status not in ("requested", "confirmed"):
            raise HTTPException(409, "quote_expired")
        quote.accepted_at = _now()
        log_access(db, user, reference, "accept_quote")
        db.commit()
    return _quote_out(quote)


@guest_router.get("/trips/{reference}/quotes/draft")
def draft_quote(reference: str, db: Session = Depends(get_db), user: User = Depends(require_user)):
    """A starting point for the doctor: this trip's last quote, else the price the patient was shown, with the wording of the
    clinic's last quote for the same treatment. Nothing is saved or sent: the doctor checks it and sends it as usual."""
    trip, role = _trip(db, user, reference)
    _only(role, "doctor", "admin")
    last, source = _latest(db, MedicalQuote, reference), "this_trip"
    if last is None:
        source = "price_list"
        last = db.scalar(select(MedicalQuote).join(MedicalTrip, MedicalTrip.reference == MedicalQuote.trip_reference)
                         .where(MedicalTrip.clinic_id == trip.clinic_id, MedicalTrip.procedure == trip.procedure)
                         .order_by(MedicalQuote.id.desc()).limit(1))
        price = (trip.package.get("cost") or {}).get("treatment")
        lines = [] if price is None else [{"label": PROCEDURES[trip.procedure], "amount": round(price)}]
    else:
        lines = last.lines
    wording = {key: getattr(last, key) if last else "" for key in ("included", "excluded", "complications")}
    return {"source": source, "lines": lines, **wording}


# Record


class Material(BaseModel):
    name: str = Field(min_length=1, max_length=80)
    maker: str = Field("", max_length=80)
    lot: str = Field("", max_length=60)


class RecordIn(BaseModel):
    performed_on: date
    doctor_name: str = Field(min_length=3, max_length=80)
    done: str = Field(min_length=10, max_length=3000)
    materials: list[Material] = Field(default_factory=list, max_length=40)
    medicines: str = Field("", max_length=1000)
    instructions: str = Field("", max_length=2000)


@guest_router.post("/trips/{reference}/record", status_code=201)
def write_record(reference: str, body: RecordIn, db: Session = Depends(get_db), user: User = Depends(require_user)):
    trip, role = _trip(db, user, reference)
    _only(role, "doctor")
    if trip.status != "confirmed" or not trip.start_date <= body.performed_on <= syria_today():
        raise HTTPException(409, "record_too_early")
    require("medical_record", user, per_user=60)
    last = _latest(db, MedicalRecord, reference)
    _alert(db, trip)
    record = MedicalRecord(trip_reference=reference, version=(last.version if last else 0) + 1, content=body.model_dump(mode="json"), written_by=user.id)
    db.add(record)
    log_access(db, user, reference, "record")
    db.commit()
    return _record_out(record)


# Follow-ups


class FollowUpIn(BaseModel):
    note: str = Field(min_length=3, max_length=1500)


@guest_router.post("/trips/{reference}/follow-ups/{milestone}", status_code=201)
def send_follow_up(reference: str, milestone: str, body: FollowUpIn, db: Session = Depends(get_db), user: User = Depends(require_user)):
    trip, role = _trip(db, user, reference)
    _only(role, "patient")
    entry = next((m for m in milestones(db, trip) if m["milestone"] == milestone), None) if trip.status == "confirmed" else None
    if entry is None or not entry["open"] or len(body.note.strip()) < 3:
        raise HTTPException(409, "not_yet")
    require("medical_follow_up", user, per_user=20)
    db.add(MedicalFollowUp(trip_reference=reference, milestone=milestone, note=body.note.strip()))
    log_access(db, user, reference, "follow_up")
    db.commit()
    return milestones(db, trip)


@guest_router.post("/trips/{reference}/follow-ups/{milestone}/reply")
def reply_follow_up(reference: str, milestone: str, body: FollowUpIn, db: Session = Depends(get_db), user: User = Depends(require_user)):
    trip, role = _trip(db, user, reference)
    _only(role, "doctor")
    row = db.scalar(select(MedicalFollowUp).where(MedicalFollowUp.trip_reference == reference, MedicalFollowUp.milestone == milestone))
    if row is None:
        raise HTTPException(404, "request_not_found")
    row.reply, row.replied_by = body.note.strip(), user.id
    _alert(db, trip)
    log_access(db, user, reference, "follow_up_reply")
    db.commit()
    return milestones(db, trip)


# Complaints


class ComplaintIn(BaseModel):
    text: str = Field(min_length=10, max_length=2000)


@guest_router.post("/trips/{reference}/complaints", status_code=201)
def complain(reference: str, body: ComplaintIn, db: Session = Depends(get_db), user: User = Depends(require_user)):
    _, role = _trip(db, user, reference)
    _only(role, "patient")
    if len(body.text.strip()) < 10:
        raise HTTPException(422, "invalid")
    require("medical_complaint", user, per_user=5, seconds=86400)
    row = MedicalComplaint(trip_reference=reference, text=body.text.strip(), due_on=syria_today() + timedelta(days=COMPLAINT_DAYS))
    db.add(row)
    log_access(db, user, reference, "complaint")
    db.commit()
    return {"text": row.text, "reply": "", "status": "open", "due_on": row.due_on}


@admin_router.get("")
def complaints(db: Session = Depends(get_db)):
    rows = db.scalars(select(MedicalComplaint).order_by(MedicalComplaint.status.desc(), MedicalComplaint.due_on).limit(MAX_ROWS)).all()
    return [{"id": c.id, "reference": c.trip_reference, "text": c.text, "reply": c.reply, "status": c.status, "due_on": c.due_on,
             "late": c.status == "open" and c.due_on < syria_today()} for c in rows]


@admin_router.post("/{complaint_id}")
def answer_complaint(complaint_id: int, body: ComplaintIn, db: Session = Depends(get_db)):
    row = db.get(MedicalComplaint, complaint_id)
    if row is None:
        raise HTTPException(404, "request_not_found")
    row.reply, row.status = body.text.strip(), "answered"
    trip = db.get(MedicalTrip, row.trip_reference)
    if trip:
        _alert(db, trip)
    db.commit()
    return {"id": row.id, "status": row.status}


# Reviews: only after a treatment trip


class ReviewIn(BaseModel):
    stars: int = Field(ge=1, le=5, strict=True)
    text: str = Field("", max_length=1000)


@guest_router.post("/trips/{reference}/review", status_code=201)
def review(reference: str, body: ReviewIn, db: Session = Depends(get_db), user: User = Depends(require_user)):
    trip, role = _trip(db, user, reference)
    _only(role, "patient")
    if trip.status != "confirmed" or trip.end_date >= syria_today() or is_doctor_of(db, user.id, trip.clinic_id):
        raise HTTPException(409, "not_yet")
    if db.scalar(select(MedicalTripReview.id).where(MedicalTripReview.trip_reference == reference)):
        raise HTTPException(409, "already_reviewed")
    db.add(MedicalTripReview(trip_reference=reference, clinic_id=trip.clinic_id, stars=body.stars, text=body.text.strip(), created_on=syria_today()))
    db.commit()
    return {"stars": body.stars, "text": body.text.strip()}


@guest_router.get("/clinics/{clinic_id}/reviews")
def clinic_reviews(clinic_id: str, db: Session = Depends(get_db)):
    """No names and no dates of treatment: who was treated is nobody's business."""
    clinic = db.get(MedicalClinic, clinic_id)
    if clinic is None or clinic.status != "live":
        raise HTTPException(404, "clinic_not_found")
    rows = db.scalars(select(MedicalTripReview).where(MedicalTripReview.clinic_id == clinic_id).order_by(MedicalTripReview.id.desc()).limit(MAX_ROWS)).all()
    enough = len(rows) >= MIN_FOR_AVERAGE
    return {"count": len(rows), "average": round(sum(r.stars for r in rows) / len(rows), 1) if enough else None,
            "needed": 0 if enough else MIN_FOR_AVERAGE - len(rows),
            "reviews": [{"stars": r.stars, "text": r.text} for r in rows[:30]]}


# The clinic's tools: what waits for the doctor


@guest_router.get("/doctor/worklist")
def worklist(db: Session = Depends(get_db), user: User = Depends(require_user)):
    clinics = list(db.scalars(select(MedicalDoctor.clinic_id).where(MedicalDoctor.user_id == user.id)))
    if not clinics:
        raise HTTPException(403, "not_a_doctor")
    today = syria_today()
    trips = db.scalars(select(MedicalTrip).where(MedicalTrip.clinic_id.in_(clinics), MedicalTrip.status.in_(("requested", "confirmed")),
                                                 MedicalTrip.end_date >= today - timedelta(days=DOCTOR_DAYS), MedicalTrip.user_id != user.id)
                       .order_by(MedicalTrip.start_date).limit(MAX_ROWS)).all()
    references = [t.reference for t in trips]
    quoted = set(db.scalars(select(MedicalQuote.trip_reference).where(MedicalQuote.trip_reference.in_(references))))
    recorded = set(db.scalars(select(MedicalRecord.trip_reference).where(MedicalRecord.trip_reference.in_(references))))
    waiting = dict(db.execute(select(MedicalFollowUp.trip_reference, func.count()).where(MedicalFollowUp.trip_reference.in_(references), MedicalFollowUp.reply == "")
                              .group_by(MedicalFollowUp.trip_reference)).all())
    names = dict(db.execute(select(User.id, User.name).where(User.id.in_([t.user_id for t in trips]))).all())
    row = lambda t: {"reference": t.reference, "patient_name": names.get(t.user_id), "procedure": t.procedure, "start": t.start_date, "end": t.end_date}  # noqa: E731
    from .medical_reminders import needs_documents

    out = {
        "needs_quote": [row(t) for t in trips if t.reference not in quoted and t.end_date >= today],
        "arriving": [row(t) for t in trips if t.status == "confirmed" and today <= t.start_date <= today + timedelta(days=30)],
        "needs_record": [row(t) for t in trips if t.status == "confirmed" and t.end_date < today and t.reference not in recorded],
        "follow_ups": [{**row(t), "waiting": waiting[t.reference]} for t in trips if t.reference in waiting],
        "needs_documents": [row(t) for t in trips if needs_documents(db, t)],
    }
    for reference in {r["reference"] for part in out.values() for r in part}:
        log_access(db, user, reference, "view")
    db.commit()
    return out


def forget(db: Session, trips) -> None:
    """Account deletion: everything written about these trips (a subquery of references)."""
    from sqlalchemy import delete

    for model in (MedicalQuote, MedicalRecord, MedicalFollowUp, MedicalComplaint, MedicalTripReview):
        db.execute(delete(model).where(model.trip_reference.in_(trips)))
    from .medical_coordinator import forget as forget_parts

    forget_parts(db, trips)
    from .medical_reminders import forget as forget_reminders

    forget_reminders(db, trips)


def export(db: Session, trips) -> dict:
    """The data download: what was written about the person's own trips."""
    def rows(model, *fields):
        return [{f: getattr(r, f) for f in fields} for r in db.scalars(select(model).where(model.trip_reference.in_(trips)))]

    return {"medical_quotes": rows(MedicalQuote, "trip_reference", "version", "lines", "total", "complications", "valid_until", "accepted_at"),
            "medical_records": rows(MedicalRecord, "trip_reference", "version", "content"),
            "medical_follow_ups": rows(MedicalFollowUp, "trip_reference", "milestone", "note", "reply"),
            "medical_complaints": rows(MedicalComplaint, "trip_reference", "text", "reply", "status"),
            "medical_trip_reviews": rows(MedicalTripReview, "trip_reference", "stars", "text")}


router = APIRouter()  # app/features loads the one called `router`
router.include_router(guest_router)
router.include_router(admin_router)
