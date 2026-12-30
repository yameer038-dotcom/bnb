"""The verified clinic file: what was checked about a clinic, when, and until when it counts.

Every item is shown to patients, also the ones nobody has checked: a clinic with no file says so. An admin records a
check after seeing the evidence; the note about the evidence is for admins only. A check lasts at most a year.
"""

from datetime import date, timedelta
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Response
from pydantic import BaseModel, Field
from sqlalchemy import UniqueConstraint, select
from sqlalchemy.orm import Mapped, Session, mapped_column

from ..auth import require_admin
from ..clock import syria_today
from ..db import Base, get_db
from ..models import User
from .medical_trips import MedicalClinic

ITEMS = ("licence", "doctor", "sterilisation", "screening", "implants", "visit")
Item = Literal["licence", "doctor", "sterilisation", "screening", "implants", "visit"]
LONGEST = timedelta(days=366)

public_router = APIRouter(prefix="/api/medical", tags=["clinic checks"])
admin_router = APIRouter(prefix="/api/admin/medical/clinics", dependencies=[Depends(require_admin)], tags=["clinic checks"])


class MedicalClinicCheck(Base):
    __tablename__ = "medical_clinic_checks"
    __table_args__ = (UniqueConstraint("clinic_id", "item"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    clinic_id: Mapped[str] = mapped_column(index=True)
    item: Mapped[str]
    detail: Mapped[str]  # what was seen, shown to patients: "Licence 1234, Ministry of Health"
    evidence: Mapped[str] = mapped_column(default="")  # how it was seen, for admins
    checked_by: Mapped[int]
    checked_on: Mapped[date]
    expires_on: Mapped[date]


def _rows(db: Session, clinic_id: str) -> dict[str, MedicalClinicCheck]:
    return {r.item: r for r in db.scalars(select(MedicalClinicCheck).where(MedicalClinicCheck.clinic_id == clinic_id))}


def clinic_file(db: Session, clinic_id: str) -> list[dict]:
    """Every item, in order: "checked", "expired" or "not_checked". An expired check no longer says what was seen."""
    rows, today, out = _rows(db, clinic_id), syria_today(), []
    for item in ITEMS:
        row = rows.get(item)
        if row is None:
            out.append({"item": item, "status": "not_checked"})
        elif row.expires_on < today:
            out.append({"item": item, "status": "expired", "checked_on": row.checked_on, "expires_on": row.expires_on})
        else:
            out.append({"item": item, "status": "checked", "detail": row.detail, "checked_on": row.checked_on, "expires_on": row.expires_on})
    return out


@public_router.get("/clinics/{clinic_id}/file")
def file(clinic_id: str, db: Session = Depends(get_db)):
    clinic = db.get(MedicalClinic, clinic_id)
    if clinic is None or clinic.status != "live":
        raise HTTPException(404, "clinic_not_found")
    return clinic_file(db, clinic_id)


class Check(BaseModel):
    detail: str = Field(min_length=3, max_length=300)
    evidence: str = Field("", max_length=1000)
    checked_on: date
    expires_on: date


def _clinic(db: Session, clinic_id: str) -> None:
    if db.get(MedicalClinic, clinic_id) is None:
        raise HTTPException(404, "clinic_not_found")


@admin_router.get("/{clinic_id}/checks")
def checks(clinic_id: str, db: Session = Depends(get_db)):
    _clinic(db, clinic_id)
    rows = _rows(db, clinic_id)
    return [{**entry, "evidence": rows[entry["item"]].evidence, "detail": rows[entry["item"]].detail} if entry["item"] in rows else entry
            for entry in clinic_file(db, clinic_id)]


@admin_router.put("/{clinic_id}/checks/{item}")
def record(clinic_id: str, item: Item, body: Check, db: Session = Depends(get_db), admin: User = Depends(require_admin)):
    _clinic(db, clinic_id)
    detail = body.detail.strip()
    if len(detail) < 3 or body.checked_on > syria_today() or not body.checked_on < body.expires_on <= body.checked_on + LONGEST:
        raise HTTPException(422, "bad_check")
    row = _rows(db, clinic_id).get(item) or MedicalClinicCheck(clinic_id=clinic_id, item=item)
    row.detail, row.evidence, row.checked_by = detail, body.evidence.strip(), admin.id
    row.checked_on, row.expires_on = body.checked_on, body.expires_on
    db.add(row)
    db.commit()
    return clinic_file(db, clinic_id)


@admin_router.delete("/{clinic_id}/checks/{item}", status_code=204)
def remove(clinic_id: str, item: Item, db: Session = Depends(get_db)):
    row = _rows(db, clinic_id).get(item)
    if row is not None:
        db.delete(row)
        db.commit()
    return Response(status_code=204)


router = APIRouter()  # app/features loads the one called `router`
router.include_router(public_router)
router.include_router(admin_router)
