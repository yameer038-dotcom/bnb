"""Power and water details, families-only places, and places guests save.

- Search filters: `power24=1` (power all day: grid power 24 hours, solar or a
  generator) and `families=1` (places that take families only).
- Saved places: signed-in users save and unsave places, and list what they saved.
"""

from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, Response
from sqlalchemy import DateTime, ForeignKey, UniqueConstraint, delete, event, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Mapped, Session, mapped_column

from ..limits import MAX_ROWS
from ..auth import require_user
from ..db import Base, get_db
from ..filters import flag, list_filter, query_filter
from ..models import Place, User
from ..schemas import PlaceOut


def has_power_all_day(place: Place) -> bool:
    return place.power_hours == 24 or bool(place.generator) or "solar" in (place.amenities or [])


@list_filter
def power_all_day(places: list, params: dict) -> list:
    return [p for p in places if has_power_all_day(p)] if flag(params, "power24") else places


@query_filter
def families_only(query, params: dict):
    return query.where(Place.families_only.is_(True)) if flag(params, "families") else query


class SavedPlace(Base):
    __tablename__ = "saved_places"
    __table_args__ = (UniqueConstraint("user_id", "place_id"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    place_id: Mapped[str] = mapped_column(ForeignKey("places.id"), index=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc))


@event.listens_for(Place, "after_delete")
def _forget_deleted_place(mapper, connection, place: Place) -> None:
    """A host deleting a place also takes it out of everyone's saved places."""
    connection.execute(delete(SavedPlace).where(SavedPlace.place_id == place.id))


router = APIRouter(prefix="/api/saved")


@router.get("", response_model=list[PlaceOut])
def saved_places(db: Session = Depends(get_db), user: User = Depends(require_user)):
    """The user's saved places that are live, last saved first."""
    query = (
        select(Place)
        .join(SavedPlace, SavedPlace.place_id == Place.id)
        .where(SavedPlace.user_id == user.id, Place.status == "live")
        .order_by(SavedPlace.created_at.desc(), SavedPlace.id.desc())
    )
    return db.scalars(query.limit(MAX_ROWS)).all()


@router.put("/{place_id}", status_code=204)
def save_place(place_id: str, db: Session = Depends(get_db), user: User = Depends(require_user)):
    """Save a place. Saving it again changes nothing."""
    place = db.get(Place, place_id)
    if place is None or place.status != "live":
        raise HTTPException(404, "place_not_found")
    exists = db.scalar(select(SavedPlace.id).where(SavedPlace.user_id == user.id, SavedPlace.place_id == place_id))
    if exists is None:
        db.add(SavedPlace(user_id=user.id, place_id=place_id))
        try:
            db.commit()
        except IntegrityError:  # saved at the same moment from another tab
            db.rollback()
    return Response(status_code=204)


@router.delete("/{place_id}", status_code=204)
def unsave_place(place_id: str, db: Session = Depends(get_db), user: User = Depends(require_user)):
    db.execute(delete(SavedPlace).where(SavedPlace.user_id == user.id, SavedPlace.place_id == place_id))
    db.commit()
    return Response(status_code=204)
