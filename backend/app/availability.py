from datetime import date

from sqlalchemy import exists, select
from sqlalchemy.orm import Session

from .models import BookingRecord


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
