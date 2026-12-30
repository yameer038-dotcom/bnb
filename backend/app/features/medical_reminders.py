"""Reminders about medical trips: what is due is found and sent, once each.

Runs with the half-hourly job (app/expiry.py) and from the admin's button. It only reminds: nothing is booked, decided
or written for anyone. A message holds the trip reference and nothing about health (see medical_alerts.py).

- the patient: a check-in that has opened, the arrival in three days, a quote about to run out, documents still missing;
- the clinic's doctors: a trip waiting for its quote, a check-in not answered, a visit without its record.
"""

import logging
import threading
from datetime import date, datetime, timedelta, timezone

from fastapi import APIRouter, Depends
from sqlalchemy import DateTime, String, UniqueConstraint, delete, select
from sqlalchemy.orm import Mapped, Session, mapped_column

from ..auth import require_admin
from ..clock import syria_today
from ..db import Base, get_db
from ..limits import MAX_ROWS
from ..models import User
from . import trust
from .medical_care import MedicalFollowUp, MedicalQuote, MedicalRecord, milestones
from .medical_files import MedicalFile
from .medical_review import MedicalDoctor, MedicalReview
from .medical_trips import MedicalTrip

log = logging.getLogger("medical_reminders")
router = APIRouter(prefix="/api/admin/medical/reminders", dependencies=[Depends(require_admin)], tags=["medical reminders"])

# Treatments a doctor cannot look at in advance without something from the patient.
NEEDS_FILES = ("dental_implants", "dental_veneers", "lasik", "hair_transplant")
OPEN = ("requested", "confirmed")
_lock = threading.Lock()  # the button and the half-hourly job together must not send twice

_PATIENT = {
    "followup": ("Rafeeq: Your check-in is open on trip {ref}.\nصار فيك تبعت متابعتك لرحلة {ref}."),
    "arrival": ("Rafeeq: Your trip {ref} starts soon. Open it to check your bookings.\nرحلتك {ref} قربت. افتحها وتأكد من حجوزاتك."),
    "quote": ("Rafeeq: The quote on trip {ref} runs out soon.\nعرض السعر على رحلتك {ref} قرب يخلص."),
    "documents": ("Rafeeq: Trip {ref} still needs your documents. Open it to add them.\nرحلتك {ref} لسا بدها أوراقك. افتحها وضيفها."),
}
_CLINIC = {
    "quote": ("Rafeeq: Trip {ref} is waiting for your quote.\nالرحلة {ref} بانتظار عرض السعر منكم."),
    "followup": ("Rafeeq: A check-in on trip {ref} is waiting for your answer.\nفي متابعة على الرحلة {ref} بانتظار ردكم."),
    "record": ("Rafeeq: Trip {ref} still needs its treatment record.\nالرحلة {ref} لسا بدها سجل العلاج."),
}


class MedicalReminder(Base):
    __tablename__ = "medical_reminders"
    __table_args__ = (UniqueConstraint("trip_reference", "kind"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    trip_reference: Mapped[str] = mapped_column(String(32), index=True)
    kind: Mapped[str] = mapped_column(String(40))
    sent_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc))


def _aware(value: datetime) -> datetime:
    return value if value.tzinfo else value.replace(tzinfo=timezone.utc)


def needs_documents(db: Session, trip: MedicalTrip) -> str:
    """"asked": the doctor asked for more and nothing has arrived since. "none": nothing at all for a treatment that needs it.
    "": nothing is missing, or the trip is over."""
    if trip.status not in OPEN or trip.end_date < syria_today():
        return ""
    last = _last_review(db, trip.reference)
    files = select(MedicalFile.id).where(MedicalFile.trip_reference == trip.reference)
    if last is not None and last.decision == "more_info":
        return "" if db.scalar(files.where(MedicalFile.created_at > last.created_at).limit(1)) else "asked"
    if last is None and trip.procedure in NEEDS_FILES and not db.scalar(files.limit(1)):
        return "none"
    return ""


def _last_review(db: Session, reference: str) -> MedicalReview | None:
    return db.scalar(select(MedicalReview).where(MedicalReview.trip_reference == reference)
                     .order_by(MedicalReview.created_at.desc(), MedicalReview.id.desc()).limit(1))


def _due(db: Session, trip: MedicalTrip, today: date, now: datetime, sent: dict[str, datetime]):
    """(kind, "patient" or "clinic", which text) for everything this trip is due, sent or not."""
    running = trip.status in OPEN and trip.end_date >= today
    age = now - _aware(trip.created_at)
    quote = db.scalar(select(MedicalQuote).where(MedicalQuote.trip_reference == trip.reference).order_by(MedicalQuote.version.desc()).limit(1))
    if trip.status == "confirmed":
        for entry in milestones(db, trip):
            if entry["open"] and (today - entry["due"]).days <= 14:  # an old trip is not flooded with every step at once
                yield f"followup_{entry['milestone']}", "patient", "followup"
        if 0 <= (trip.start_date - today).days <= 3:
            yield "arrival", "patient", "arrival"
        record = db.scalar(select(MedicalRecord.id).where(MedicalRecord.trip_reference == trip.reference).limit(1))
        if not record and 2 <= (today - trip.end_date).days <= 30:
            yield "clinic_record", "clinic", "record"
        for row in db.scalars(select(MedicalFollowUp).where(MedicalFollowUp.trip_reference == trip.reference, MedicalFollowUp.reply == "")):
            if now - _aware(row.sent_at) >= timedelta(days=3):
                yield f"clinic_followup_{row.milestone}", "clinic", "followup"
    if not running:
        return
    if quote is None:
        if age >= timedelta(days=2):
            yield "clinic_quote", "clinic", "quote"
    elif quote.accepted_at is None and 0 <= (quote.valid_until - today).days <= 3:
        yield f"quote_{quote.version}", "patient", "quote"
    missing = needs_documents(db, trip)
    if missing and age >= timedelta(days=1):
        first = f"documents_{_last_review(db, trip.reference).id}" if missing == "asked" else "documents"
        yield first, "patient", "documents"
        # once more in the last week, but not the same day as the first
        if first in sent and 0 <= (trip.start_date - today).days <= 7 and now - _aware(sent[first]) >= timedelta(days=1):
            yield f"{first}_again", "patient", "documents"


def _people(db: Session, trip: MedicalTrip, who: str) -> list[User]:
    if who == "patient":
        found = [db.get(User, trip.user_id)]
    else:
        found = db.scalars(select(User).join(MedicalDoctor, MedicalDoctor.user_id == User.id)
                           .where(MedicalDoctor.clinic_id == trip.clinic_id, User.id != trip.user_id).order_by(User.id)).all()
    return [u for u in found if u is not None and not u.email.endswith("@deleted.invalid")]


def send_due(db: Session, now: datetime | None = None) -> list[dict]:
    """Send every reminder that is due and not yet sent. Returns [{"reference", "kind"}]."""
    with _lock:
        now = now or datetime.now(timezone.utc)
        today = syria_today()
        trips = db.scalars(select(MedicalTrip).where(MedicalTrip.status.in_(OPEN),
                                                     MedicalTrip.end_date >= today - timedelta(days=400))).all()  # follow-ups run a year
        out = []
        for trip in trips:
            sent = dict(db.execute(select(MedicalReminder.kind, MedicalReminder.sent_at)
                                   .where(MedicalReminder.trip_reference == trip.reference)).all())
            for kind, who, text in list(_due(db, trip, today, now, sent)):
                people = [] if kind in sent else _people(db, trip, who)
                if not people:  # sent before, or nobody to tell yet: try again next time
                    continue
                message = (_PATIENT if who == "patient" else _CLINIC)[text].format(ref=trip.reference)
                db.add(MedicalReminder(trip_reference=trip.reference, kind=kind, sent_at=now))
                # trust.py's listeners queue and send what is put here, in the same transaction as the row above
                db.info.setdefault("trust_alerts", []).extend((*trust._contact(person), message) for person in people)
                db.commit()
                out.append({"reference": trip.reference, "kind": kind})
        return out


def forget(db: Session, trips) -> None:
    db.execute(delete(MedicalReminder).where(MedicalReminder.trip_reference.in_(trips)))


@router.get("")
def recent(db: Session = Depends(get_db)):
    """What went out, and which trips still wait for documents."""
    rows = db.scalars(select(MedicalReminder).order_by(MedicalReminder.id.desc()).limit(50)).all()
    open_trips = db.scalars(select(MedicalTrip).where(MedicalTrip.status.in_(OPEN), MedicalTrip.end_date >= syria_today())
                            .order_by(MedicalTrip.start_date).limit(MAX_ROWS)).all()
    waiting = [{"reference": t.reference, "start": t.start_date, "state": state} for t in open_trips if (state := needs_documents(db, t))]
    return {"sent": [{"reference": r.trip_reference, "kind": r.kind, "at": _aware(r.sent_at)} for r in rows], "waiting": waiting}


@router.post("/run")
def run(db: Session = Depends(get_db)):
    return {"sent": len(send_due(db))}
