from datetime import date, datetime, timezone

from sqlalchemy import JSON, DateTime, ForeignKey, String
from sqlalchemy.orm import Mapped, mapped_column

from .db import Base


class Place(Base):
    __tablename__ = "places"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    position: Mapped[int]
    type: Mapped[str] = mapped_column(String(32), index=True)
    city: Mapped[str] = mapped_column(String(32), index=True)
    price: Mapped[int]
    max_guests: Mapped[int]
    bedrooms: Mapped[int]
    # Text in both languages: {"en": ..., "ar": ...}
    name: Mapped[dict] = mapped_column(JSON)
    where: Mapped[dict] = mapped_column(JSON)
    about: Mapped[dict] = mapped_column(JSON)


class BookingRecord(Base):
    __tablename__ = "bookings"

    reference: Mapped[str] = mapped_column(String(32), primary_key=True)
    place_id: Mapped[str] = mapped_column(ForeignKey("places.id"), index=True)
    check_in: Mapped[date]
    check_out: Mapped[date]
    guests: Mapped[int]
    pay_method: Mapped[str] = mapped_column(String(16))
    transaction_number: Mapped[str] = mapped_column(String(40))
    total: Mapped[float]
    pay_now: Mapped[float]
    status: Mapped[str] = mapped_column(String(16), default="pending")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc))
