"""Alerts about medical trips: the admins hear of a new or cancelled request, the patient of the answer.

A message holds the trip reference only: never the procedure, the clinic or anything else about
health. It listens to the database session, so medical_trips.py does not call it, and it hands the
alerts to the same machinery as the booking alerts in trust.py (sent after the commit; with a real
provider they are queued in the same transaction).
"""

import logging

from sqlalchemy import event, select
from sqlalchemy.orm import Session

from ..models import User
from . import notify, trust
from .medical_trips import MedicalTrip

log = logging.getLogger("medical_alerts")

_TEXTS = {
    "requested": ("SYRIAbnb: New trip request {ref}. Open the admin page to answer.\n"
                  "طلب رحلة جديد {ref}. افتح صفحة الإدارة للرد."),
    "cancelled": ("SYRIAbnb: Trip request {ref} was cancelled.\n"
                  "تم إلغاء طلب الرحلة {ref}."),
    "confirmed": ("SYRIAbnb: Your trip request {ref} was confirmed.\n"
                  "تم تأكيد طلب رحلتك {ref}."),
    "declined": ("SYRIAbnb: Sorry, your trip request {ref} was declined.\n"
                 "نعتذر، تم رفض طلب رحلتك {ref}."),
}


def _alerts(session: Session, reference: str, user_id: int, status: str) -> list[tuple[str, str, str]]:
    """Who is told about this status, on which channel, and what."""
    if status in ("requested", "cancelled"):
        people = session.scalars(select(User).where(User.role == "admin").order_by(User.id)).all()
        if not people:  # nobody will answer: the operator has to know (no personal data here)
            log.error("a trip was %s but there is no admin to tell: make one with python -m app.make_admin", status)
    elif status in ("confirmed", "declined"):
        people = [person for person in [session.get(User, user_id)] if person]
    else:
        return []
    text = _TEXTS[status].format(ref=reference)
    return [(*trust._contact(person), text) for person in people]


@event.listens_for(Session, "after_flush")
def _new_request(session: Session, _context) -> None:
    """A new trip: trust.py's listeners save and send what is put in `trust_alerts`."""
    try:
        for obj in session.new:
            if isinstance(obj, MedicalTrip) and obj.status == "requested":
                session.info.setdefault("trust_alerts", []).extend(_alerts(session, obj.reference, obj.user_id, obj.status))
    except Exception:  # an alert never breaks what it is about
        log.exception("could not prepare a trip alert")


@event.listens_for(Session, "do_orm_execute")
def _status_change(state):
    """A status changes with one `update` statement, which no flush sees: note the trips before it and read them after."""
    if not state.is_update or state.bind_mapper is None or state.bind_mapper.class_ is not MedicalTrip:
        return None
    session = state.session
    columns = select(MedicalTrip.reference, MedicalTrip.user_id, MedicalTrip.status)
    where = state.statement.whereclause
    before = {row.reference: row.status for row in session.execute(columns if where is None else columns.where(where))}
    result = state.invoke_statement()
    if not result.rowcount:  # someone else answered first
        return result
    try:
        alerts = []
        for row in session.execute(columns.where(MedicalTrip.reference.in_(before))).all():
            if row.status != before[row.reference]:
                alerts += _alerts(session, row.reference, row.user_id, row.status)
        if notify.backend() == "log":
            session.info.setdefault("trust_alerts", []).extend(alerts)
        elif alerts:  # there is no flush to hang them on: queue them here, in the same transaction as the change
            for alert in alerts:
                notify.enqueue(session, *alert)
            session.info["trust_alerts_saved"] = True
    except Exception:
        log.exception("could not prepare a trip alert")
    return result
