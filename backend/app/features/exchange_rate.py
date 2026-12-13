"""The US dollar to Syrian pound rate, set by admins and shown next to prices."""

from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field
from sqlalchemy import String
from sqlalchemy.orm import Mapped, Session, mapped_column

from ..auth import require_admin
from ..db import Base, get_db
from ..models import User

RATE_KEY = "usd_syp"


class Setting(Base):
    __tablename__ = "app_settings"

    key: Mapped[str] = mapped_column(String(32), primary_key=True)
    value: Mapped[str] = mapped_column(String(200))


router = APIRouter(prefix="/api")


class Rate(BaseModel):
    rate: float | None = Field(None, gt=0, le=10_000_000)


def current_rate(db: Session) -> float | None:
    setting = db.get(Setting, RATE_KEY)
    return float(setting.value) if setting else None


@router.get("/settings/rate", response_model=Rate)
def get_rate(db: Session = Depends(get_db)):
    return Rate(rate=current_rate(db))


@router.put("/admin/settings/rate", response_model=Rate)
def set_rate(body: Rate, db: Session = Depends(get_db), admin: User = Depends(require_admin)):
    """Set the rate, or clear it with {"rate": null}."""
    setting = db.get(Setting, RATE_KEY)
    if body.rate is None:
        if setting:
            db.delete(setting)
    elif setting:
        setting.value = str(body.rate)
    else:
        db.add(Setting(key=RATE_KEY, value=str(body.rate)))
    db.commit()
    return Rate(rate=current_rate(db))
