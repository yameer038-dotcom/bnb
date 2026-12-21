"""Signed-in users report a listing (a home, a car, a driver, a guide or an event); admins close reports, optionally hiding the listing."""

from datetime import datetime, timezone
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import DateTime, ForeignKey, String, select
from sqlalchemy.orm import Mapped, Session, mapped_column

from ..limits import MAX_ROWS
from ..ratelimit import require
from ..auth import require_admin, require_user
from ..db import Base, get_db
from ..models import Place, User
from .messages import UtcDatetime

REASONS = ("wrong_info", "fake", "unsafe", "offensive", "other")


class Report(Base):
    __tablename__ = "reports"

    id: Mapped[int] = mapped_column(primary_key=True)
    # The id of a home or of a service listing (car, driver, guide, event): `place_id` is the old column name.
    place_id: Mapped[str] = mapped_column(String(64), index=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"))
    reason: Mapped[str] = mapped_column(String(16))
    text: Mapped[str] = mapped_column(String(500), default="")
    status: Mapped[str] = mapped_column(String(8), default="open", index=True)  # open or closed
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc))
    closed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))


router = APIRouter(prefix="/api")


class ReportIn(BaseModel):
    reason: Literal[REASONS]
    text: str = Field("", max_length=500)


class ReportOut(BaseModel):
    id: int
    place_id: str
    place_name: dict[str, str]
    place_status: str
    kind: str = "home"  # home, car_rental, transport, guides or events
    reporter_email: str
    reason: str
    text: str
    status: str
    created_at: UtcDatetime


def _listing(db: Session, listing_id: str):
    """The home or the service listing a report is about, and what it is ("home" or the service name)."""
    from .services.models import ServiceListing

    place = db.get(Place, listing_id)
    if place is not None:
        return place, "home"
    listing = db.get(ServiceListing, listing_id)
    return (listing, listing.service) if listing is not None else (None, None)


def _out(report: Report, listing, kind: str, user: User) -> ReportOut:
    name = listing.name if kind == "home" else (listing.title or {})
    return ReportOut(id=report.id, place_id=listing.id, place_name=name, place_status=listing.status, kind=kind,
                     reporter_email=user.email, reason=report.reason, text=report.text,
                     status=report.status, created_at=report.created_at)


def _open_report_of(db: Session, user: User, listing_id: str):
    """This person's report on this listing that nobody has closed yet."""
    return db.scalar(select(Report).where(Report.user_id == user.id, Report.place_id == listing_id, Report.status == "open"))


@router.post("/places/{place_id}/report", status_code=201)
def report_place(place_id: str, body: ReportIn, db: Session = Depends(get_db), user: User = Depends(require_user)):
    place = db.get(Place, place_id)
    if place is None or place.status != "live":
        raise HTTPException(404, "place_not_found")
    require("report", user, per_user=10, per_ip=30, seconds=86400)  # spam cannot bury a real report (BE4-15)
    if (same := _open_report_of(db, user, place.id)) is not None:
        return {"id": same.id, "status": same.status}
    report = Report(place_id=place.id, user_id=user.id, reason=body.reason, text=body.text.strip(), status="open")
    db.add(report)
    db.commit()
    return {"id": report.id, "status": report.status}


@router.post("/listings/{listing_id}/report", status_code=201)
def report_listing(listing_id: str, body: ReportIn, db: Session = Depends(get_db), user: User = Depends(require_user)):
    """The same for a car, a driver, a guide or an event (PROD-05)."""
    from .services.models import ServiceListing

    listing = db.get(ServiceListing, listing_id)
    if listing is None or listing.status != "live":
        raise HTTPException(404, "listing_not_found")
    require("report", user, per_user=10, per_ip=30, seconds=86400)
    if (same := _open_report_of(db, user, listing.id)) is not None:
        return {"id": same.id, "status": same.status}
    report = Report(place_id=listing.id, user_id=user.id, reason=body.reason, text=body.text.strip(), status="open")
    db.add(report)
    db.commit()
    return {"id": report.id, "status": report.status}


@router.get("/admin/reports", response_model=list[ReportOut])
def reports(status: str = "open", db: Session = Depends(get_db), admin: User = Depends(require_admin)):
    # "unsafe" first, then the newest: a flood of small reports cannot push a serious one out of the first 500 (BE4-15)
    query = select(Report, User).join(User, Report.user_id == User.id).order_by((Report.reason == "unsafe").desc(), Report.created_at.desc())
    if status:
        query = query.where(Report.status == status)
    out = []
    for report, user in db.execute(query.limit(MAX_ROWS)).all():
        listing, kind = _listing(db, report.place_id)
        if listing is not None:  # a listing that was deleted since takes its reports with it
            out.append(_out(report, listing, kind, user))
    return out


class CloseIn(BaseModel):
    suspend: bool = False


@router.post("/admin/reports/{report_id}/close", response_model=ReportOut)
def close_report(report_id: int, body: CloseIn, db: Session = Depends(get_db), admin: User = Depends(require_admin)):
    from .admin import set_listing_suspended, set_suspended

    report = db.get(Report, report_id)
    if report is None:
        raise HTTPException(404, "report_not_found")
    if report.status != "open":
        raise HTTPException(409, "not_open")
    report.status = "closed"
    report.closed_at = datetime.now(timezone.utc)
    listing, kind = _listing(db, report.place_id)
    if listing is None:  # the listing was deleted: nothing left to show or suspend; the report is closed (BE5-14)
        db.commit()
        raise HTTPException(404, "listing_not_found")
    if body.suspend and listing is not None:
        (set_suspended if kind == "home" else set_listing_suspended)(db, report.place_id, True)
    db.commit()
    return _out(report, listing, kind, db.get(User, report.user_id))
