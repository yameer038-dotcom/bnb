"""Signed-in users report a listing; admins close reports, optionally suspending the place."""

from datetime import datetime, timezone
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import DateTime, ForeignKey, String, select
from sqlalchemy.orm import Mapped, Session, mapped_column

from ..limits import MAX_ROWS
from ..auth import require_admin, require_user
from ..db import Base, get_db
from ..models import Place, User
from .messages import UtcDatetime

REASONS = ("wrong_info", "fake", "unsafe", "offensive", "other")


class Report(Base):
    __tablename__ = "reports"

    id: Mapped[int] = mapped_column(primary_key=True)
    place_id: Mapped[str] = mapped_column(ForeignKey("places.id"), index=True)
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
    reporter_email: str
    reason: str
    text: str
    status: str
    created_at: UtcDatetime


def _out(report: Report, place: Place, user: User) -> ReportOut:
    return ReportOut(id=report.id, place_id=place.id, place_name=place.name, place_status=place.status,
                     reporter_email=user.email, reason=report.reason, text=report.text,
                     status=report.status, created_at=report.created_at)


@router.post("/places/{place_id}/report", status_code=201)
def report_place(place_id: str, body: ReportIn, db: Session = Depends(get_db), user: User = Depends(require_user)):
    place = db.get(Place, place_id)
    if place is None or place.status != "live":
        raise HTTPException(404, "place_not_found")
    report = Report(place_id=place.id, user_id=user.id, reason=body.reason, text=body.text.strip(), status="open")
    db.add(report)
    db.commit()
    return {"id": report.id, "status": report.status}


@router.get("/admin/reports", response_model=list[ReportOut])
def reports(status: str = "open", db: Session = Depends(get_db), admin: User = Depends(require_admin)):
    query = (
        select(Report, Place, User)
        .join(Place, Report.place_id == Place.id)
        .join(User, Report.user_id == User.id)
        .order_by(Report.created_at.desc())
    )
    if status:
        query = query.where(Report.status == status)
    return [_out(*row) for row in db.execute(query.limit(MAX_ROWS)).all()]


class CloseIn(BaseModel):
    suspend: bool = False


@router.post("/admin/reports/{report_id}/close", response_model=ReportOut)
def close_report(report_id: int, body: CloseIn, db: Session = Depends(get_db), admin: User = Depends(require_admin)):
    from .admin import set_suspended

    report = db.get(Report, report_id)
    if report is None:
        raise HTTPException(404, "report_not_found")
    if report.status != "open":
        raise HTTPException(409, "not_open")
    report.status = "closed"
    report.closed_at = datetime.now(timezone.utc)
    if body.suspend:
        set_suspended(db, report.place_id, True)
    db.commit()
    return _out(report, db.get(Place, report.place_id), db.get(User, report.user_id))
