"""Exchange rates from the US dollar, set by admins and shown next to prices.

Prices are in US dollars. Admins set how many Syrian pounds, euros, Turkish lira,
UAE dirhams and Saudi riyals one dollar buys; each guest picks which one to see
beside the dollar. The Syrian pound has its own older endpoints too.

Syrian pounds are always NEW pounds. Syria removed two zeros on 1 January 2026 (100 old = 1 new; Al Jazeera,
5 January 2026: https://www.aljazeera.com/economy/2026/1/5/syrias-new-currency-removes-al-assad-family-images-seeks-to-boost-economy).
A dollar is a hundred-odd new pounds or over ten thousand old ones, so the size of a rate says which was meant.
This file is the only place that decides (new_pounds): a rate of 1000 or more is in old pounds and is divided by 100.
- Newly entered rates are converted before they are saved. 100000 or more is refused (still 1000 or more after
  converting), so a saved rate is always under 1000 and converting it again changes nothing.
- A rate saved before this rule (14800) is converted each time it is read; reading never writes it back.
Everything that shows pounds gets the converted number from here and converts nothing itself.
"""

from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field
from sqlalchemy import String
from sqlalchemy.orm import Mapped, Session, mapped_column

from ..auth import require_admin
from ..db import Base, get_db
from ..models import User

RATE_KEY = "usd_syp"
OLD_POUND_RATE_FROM = 1000  # a rate from here up is in old pounds
OLD_PER_NEW = 100


class Setting(Base):
    __tablename__ = "app_settings"

    key: Mapped[str] = mapped_column(String(32), primary_key=True)
    value: Mapped[str] = mapped_column(String(200))


router = APIRouter(prefix="/api")


class Rate(BaseModel):
    rate: float | None = Field(None, gt=0, le=10_000_000)


def new_pounds(rate: float) -> float:
    """A pounds-per-dollar rate in new pounds, whichever pounds it was given in."""
    return round(rate / OLD_PER_NEW, 4) if rate >= OLD_POUND_RATE_FROM else rate


def entered_pounds(rate: float) -> float:
    """What a newly entered pound rate is saved as; refused when it makes no sense even as old pounds."""
    converted = new_pounds(rate)
    if converted >= OLD_POUND_RATE_FROM:
        raise HTTPException(422, "rate_too_big")
    return converted


def _read(db: Session, key: str) -> float | None:
    setting = db.get(Setting, key)
    if not setting:
        return None
    value = float(setting.value)
    if key != RATE_KEY:
        return value
    value = new_pounds(value)
    return value if value < OLD_POUND_RATE_FROM else None  # an old saved typo: show no pounds rather than wrong ones


def _write(db: Session, key: str, rate: float | None) -> None:
    """Save a rate, or clear it with None."""
    setting = db.get(Setting, key)
    if rate is None:
        if setting:
            db.delete(setting)
    else:
        value = str(entered_pounds(rate) if key == RATE_KEY else rate)
        if setting:
            setting.value = value
        else:
            db.add(Setting(key=key, value=value))
    db.commit()


def current_rate(db: Session) -> float | None:
    return _read(db, RATE_KEY)


@router.get("/settings/rate", response_model=Rate)
def get_rate(db: Session = Depends(get_db)):
    return Rate(rate=current_rate(db))


@router.put("/admin/settings/rate", response_model=Rate)
def set_rate(body: Rate, db: Session = Depends(get_db), admin: User = Depends(require_admin)):
    """Set the rate, or clear it with {"rate": null}."""
    _write(db, RATE_KEY, body.rate)
    return Rate(rate=current_rate(db))


CURRENCIES = ("syp", "eur", "try", "aed", "sar")
Currency = Literal[CURRENCIES]


def rates(db: Session) -> dict[str, float | None]:
    return {code: _read(db, f"usd_{code}") for code in CURRENCIES}


@router.get("/settings/rates")
def get_rates(db: Session = Depends(get_db)) -> dict[str, float | None]:
    """How much of each currency one US dollar buys; null when not set. syp is in new pounds."""
    return rates(db)


@router.get("/admin/settings/rates/syp/preview", response_model=Rate)
def preview_pound_rate(rate: float = Query(gt=0, le=10_000_000), admin: User = Depends(require_admin)):
    """What this number would be saved as, for the admin form. Saves nothing."""
    return Rate(rate=entered_pounds(rate))


@router.put("/admin/settings/rates/{currency}")
def set_currency_rate(currency: Currency, body: Rate, db: Session = Depends(get_db), admin: User = Depends(require_admin)):
    """Set one currency's rate, or clear it with {"rate": null}."""
    _write(db, f"usd_{currency}", body.rate)
    return rates(db)
