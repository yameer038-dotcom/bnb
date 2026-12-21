"""Hosts manage their own places."""

import secrets

from fastapi import APIRouter, Depends, HTTPException, Response
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from .limits import MAX_ROWS
from .auth import require_host
from .db import get_db
from .models import BookingRecord, Place, User
from .schemas import PlaceIn, PlaceOut
from .storage import remove_files

router = APIRouter(prefix="/api/host/places")


def own_place(place_id: str, db: Session, host: User) -> Place:
    place = db.get(Place, place_id)
    if place is None:
        raise HTTPException(404, "place_not_found")
    if place.owner_id != host.id:
        raise HTTPException(403, "not_yours")
    return place


def address_key(place: Place) -> tuple[str, str]:
    """The address the tick vouches for: the city and the main text of the area. A translation added later is not a new address (BE3-07)."""
    where = place.where or {}
    return (place.city or "", next((str(where[lang]).strip().lower() for lang in ("en", "ar", "fr", "de") if where.get(lang)), ""))


def is_complete(place: Place) -> bool:
    return bool(place.price and place.type and place.city and any(place.name.values()))


@router.get("", response_model=list[PlaceOut])
def my_places(db: Session = Depends(get_db), host: User = Depends(require_host)):
    return db.scalars(select(Place).where(Place.owner_id == host.id).order_by(Place.position).limit(MAX_ROWS)).all()


@router.post("", response_model=PlaceOut, status_code=201)
def create_place(body: PlaceIn, db: Session = Depends(get_db), host: User = Depends(require_host)):
    position = (db.scalar(select(func.max(Place.position))) or 0) + 1
    data = body.model_dump()
    # A draft may have no type or city yet: the database keeps them as empty text, and publishing needs both (E2E-03).
    data["type"], data["city"] = data["type"] or "", data["city"] or ""
    place = Place(id=f"p-{secrets.token_hex(6)}", position=position, owner_id=host.id, status="draft", **data)
    db.add(place)
    db.commit()
    return place


@router.get("/{place_id}", response_model=PlaceOut)
def get_place(place_id: str, db: Session = Depends(get_db), host: User = Depends(require_host)):
    return own_place(place_id, db, host)


@router.patch("/{place_id}", response_model=PlaceOut)
def update_place(place_id: str, body: PlaceIn, db: Session = Depends(get_db), host: User = Depends(require_host)):
    place = own_place(place_id, db, host)
    before = address_key(place)
    for field, value in body.model_dump(exclude_unset=True).items():
        setattr(place, field, "" if field in ("type", "city") and value is None else value)
    if place.day_start and place.day_end and place.day_start >= place.day_end:
        db.rollback()
        raise HTTPException(422, "bad_hours")  # PATCH of one hour only was not checked against the other (BE3-12)
    # A home that guests have seen has a checked address; hiding it first must not be a way round the check (BE3-06).
    if (place.status == "live" or place.was_live) and address_key(place) != before:
        from .features.verification import recheck

        recheck(db, host.id, "address_changed")  # a new address is checked again
    if place.status == "live" and not is_complete(place):
        db.rollback()
        raise HTTPException(400, "incomplete")
    db.commit()
    return place


@router.post("/{place_id}/publish", response_model=PlaceOut)
def publish_place(place_id: str, db: Session = Depends(get_db), host: User = Depends(require_host)):
    place = own_place(place_id, db, host)
    if place.status == "suspended":
        raise HTTPException(403, "suspended")
    if not is_complete(place):
        raise HTTPException(400, "incomplete")
    if not host.phone_verified:
        raise HTTPException(400, "phone_not_verified")
    from .features.verification import require_verified

    require_verified(db, host, "home")  # a home goes live only once its host has the verified tick
    place.status = "live"
    place.was_live = True
    db.commit()
    return place


@router.post("/{place_id}/unpublish", response_model=PlaceOut)
def unpublish_place(place_id: str, db: Session = Depends(get_db), host: User = Depends(require_host)):
    """Hide a home from guests (renovation, family staying, a break): it becomes a draft. Accepted bookings stay
    valid and keep their dates; publishing again brings it back (E2E-06)."""
    place = own_place(place_id, db, host)
    if place.status == "live":
        place.status = "draft"
        db.commit()
    return place


@router.delete("/{place_id}", status_code=204)
def delete_place(place_id: str, db: Session = Depends(get_db), host: User = Depends(require_host)):
    place = own_place(place_id, db, host)
    if db.scalar(select(func.count()).where(BookingRecord.place_id == place.id)):
        raise HTTPException(409, "has_bookings")
    photos = list(place.photos)
    from .features.reports import Report

    for report in db.scalars(select(Report).where(Report.place_id == place.id)):
        db.delete(report)
    db.delete(place)
    db.commit()
    remove_files(photos)
    return Response(status_code=204)
