"""Host availability calendar and pricing rules.

Hosts block and unblock dates and add seasonal prices for their own places. The
weekend price and the minimum number of nights are columns on `places`, set with
the normal listing update (PATCH /api/host/places/{id}).

Price of one night, most specific first: a seasonal price covering that night,
else the weekend price for Friday and Saturday nights (Syria's weekend), else
the base price.
"""

from datetime import date, timedelta

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import Date, ForeignKey, String, delete, event, exists, select
from sqlalchemy.orm import Mapped, Session, mapped_column

from ..limits import MAX_ROWS
from ..clock import syria_today
from ..auth import require_host
from ..db import Base, get_db
from ..host import own_place
from ..models import BookingRecord, Place, User
from ..schemas import NightPrice

router = APIRouter(prefix="/api/host/places")

WEEKEND = (4, 5)  # Friday and Saturday nights (date.weekday())


class BlockedDate(Base):
    __tablename__ = "blocked_dates"

    place_id: Mapped[str] = mapped_column(String(64), ForeignKey("places.id"), primary_key=True)
    day: Mapped[date] = mapped_column(Date, primary_key=True)


class SeasonPrice(Base):
    """A price for every night from `start` to `end`, both included."""

    __tablename__ = "season_prices"

    id: Mapped[int] = mapped_column(primary_key=True)
    place_id: Mapped[str] = mapped_column(String(64), ForeignKey("places.id"), index=True)
    start: Mapped[date]
    end: Mapped[date]
    price: Mapped[int]


@event.listens_for(Place, "before_delete")
def _forget_place(mapper, connection, place):
    """A deleted listing takes its blocked dates and seasons with it."""
    connection.execute(delete(BlockedDate).where(BlockedDate.place_id == place.id))
    connection.execute(delete(SeasonPrice).where(SeasonPrice.place_id == place.id))


def days(start: date, end: date):
    """Every date from start up to, not including, end."""
    for n in range((end - start).days):
        yield start + timedelta(days=n)


def is_blocked(db: Session, place_id: str, start: date, end: date) -> bool:
    """True if the host blocked any date from start up to, not including, end."""
    return db.scalar(
        select(exists().where(BlockedDate.place_id == place_id, BlockedDate.day >= start, BlockedDate.day < end))
    )


def nightly_prices(db: Session, place: Place, start: date, end: date) -> list[NightPrice]:
    """The real price of each night from start up to, not including, end."""
    seasons = db.scalars(
        select(SeasonPrice).where(SeasonPrice.place_id == place.id, SeasonPrice.start < end, SeasonPrice.end >= start)
    ).all()
    result = []
    for night in days(start, end):
        season = next((s for s in seasons if s.start <= night <= s.end), None)
        if season:
            result.append(NightPrice(date=night, price=season.price, rate="season"))
        elif place.weekend_price and night.weekday() in WEEKEND:
            result.append(NightPrice(date=night, price=place.weekend_price, rate="weekend"))
        else:
            result.append(NightPrice(date=night, price=place.price, rate="base"))
    return result


# --- Host endpoints ---------------------------------------------------------


class Dates(BaseModel):
    dates: list[date] = Field(min_length=1, max_length=366)


class SeasonIn(BaseModel):
    start: date
    end: date
    price: int = Field(ge=1, le=100_000)


class SeasonOut(SeasonIn):
    id: int


class Day(BaseModel):
    date: date
    status: str  # booked, pending, blocked or free
    kind: str | None = None  # "day" when the booking is day use
    price: int | None
    rate: str | None
    past: bool


class Calendar(BaseModel):
    month: str
    days: list[Day]
    seasons: list[SeasonOut]


def _month(value: str | None) -> date:
    if not value:
        return syria_today().replace(day=1)
    try:
        year, month = (int(part) for part in value.split("-"))
        if not 2000 <= year <= 2100:
            raise ValueError("year")
        return date(year, month, 1)
    except ValueError:
        raise HTTPException(400, "bad_month")


def _seasons(db: Session, place_id: str) -> list[SeasonOut]:
    rows = db.scalars(select(SeasonPrice).where(SeasonPrice.place_id == place_id).order_by(SeasonPrice.start).limit(MAX_ROWS))
    return [SeasonOut(id=s.id, start=s.start, end=s.end, price=s.price) for s in rows]


@router.get("/{place_id}/calendar", response_model=Calendar)
def calendar(place_id: str, month: str | None = None, db: Session = Depends(get_db), host: User = Depends(require_host)):
    place = own_place(place_id, db, host)
    first = _month(month)
    after = (first + timedelta(days=32)).replace(day=1)
    blocked = set(
        db.scalars(select(BlockedDate.day).where(BlockedDate.place_id == place.id, BlockedDate.day >= first, BlockedDate.day < after))
    )
    bookings = db.scalars(
        select(BookingRecord).where(
            BookingRecord.place_id == place.id,
            BookingRecord.status.in_(("accepted", "pending")),
            BookingRecord.check_in < after,
            BookingRecord.check_out > first,
        )
    ).all()
    prices = {n.date: n for n in nightly_prices(db, place, first, after)} if place.price else {}
    today = syria_today()
    result = []
    for day in days(first, after):
        covering = [b for b in bookings if b.check_in <= day < b.check_out]
        accepted = next((b for b in covering if b.status == "accepted"), None)
        pending = next((b for b in covering if b.status == "pending"), None)
        if accepted:
            status, booking = "booked", accepted
        elif day in blocked:
            status, booking = "blocked", None
        elif pending:
            status, booking = "pending", pending
        else:
            status, booking = "free", None
        night = prices.get(day)
        result.append(Day(
            date=day,
            status=status,
            kind="day" if booking is not None and booking.kind == "day" else None,
            price=night.price if night else None,
            rate=night.rate if night else None,
            past=day < today,
        ))
    return Calendar(month=first.strftime("%Y-%m"), days=result, seasons=_seasons(db, place.id))


@router.post("/{place_id}/block", status_code=204)
def block(place_id: str, body: Dates, db: Session = Depends(get_db), host: User = Depends(require_host)):
    place = own_place(place_id, db, host)
    if min(body.dates) < syria_today():
        raise HTTPException(400, "past_date")
    for day in set(body.dates):
        if db.get(BlockedDate, (place.id, day)) is None:
            db.add(BlockedDate(place_id=place.id, day=day))
    db.commit()


@router.post("/{place_id}/unblock", status_code=204)
def unblock(place_id: str, body: Dates, db: Session = Depends(get_db), host: User = Depends(require_host)):
    place = own_place(place_id, db, host)
    db.execute(delete(BlockedDate).where(BlockedDate.place_id == place.id, BlockedDate.day.in_(body.dates)))
    db.commit()


@router.get("/{place_id}/seasons", response_model=list[SeasonOut])
def seasons(place_id: str, db: Session = Depends(get_db), host: User = Depends(require_host)):
    return _seasons(db, own_place(place_id, db, host).id)


@router.post("/{place_id}/seasons", response_model=SeasonOut, status_code=201)
def add_season(place_id: str, body: SeasonIn, db: Session = Depends(get_db), host: User = Depends(require_host)):
    place = own_place(place_id, db, host)
    if body.end < body.start:
        raise HTTPException(400, "bad_dates")
    if body.end < syria_today():
        raise HTTPException(400, "past_date")
    overlap = select(exists().where(SeasonPrice.place_id == place.id, SeasonPrice.start <= body.end, SeasonPrice.end >= body.start))
    if db.scalar(overlap):
        raise HTTPException(409, "season_overlap")
    season = SeasonPrice(place_id=place.id, **body.model_dump())
    db.add(season)
    db.commit()
    return SeasonOut(id=season.id, **body.model_dump())


@router.delete("/{place_id}/seasons/{season_id}", status_code=204)
def remove_season(place_id: str, season_id: int, db: Session = Depends(get_db), host: User = Depends(require_host)):
    place = own_place(place_id, db, host)
    season = db.get(SeasonPrice, season_id)
    if season is None or season.place_id != place.id:
        raise HTTPException(404, "season_not_found")
    db.delete(season)
    db.commit()
