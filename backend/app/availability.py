import threading
from datetime import date

from sqlalchemy import exists, select
from sqlalchemy.orm import Session

from .models import BookingRecord


# Accepting a request checks "are these dates free?" and then saves. Two accepts at the same moment
# could both pass the check, so the check and the save happen under this lock (one server process;
# with a multi-process database the place row is locked as well, see lock_place).
accept_lock = threading.Lock()


def lock_place(db: Session, model, row_id: str) -> None:
    """Row lock on databases that support it (no effect on SQLite, where accept_lock does the job)."""
    db.execute(select(model.id).where(model.id == row_id).with_for_update())


def is_taken(db: Session, place_id: str, check_in: date, check_out: date, ignore: str | None = None) -> bool:
    """True if an accepted booking overlaps these nights. Leaving and arriving on the same day is fine."""
    return db.scalar(
        select(
            exists().where(
                BookingRecord.place_id == place_id,
                BookingRecord.status == "accepted",
                BookingRecord.check_in < check_out,
                BookingRecord.check_out > check_in,
                BookingRecord.reference != (ignore or ""),
            )
        )
    )
