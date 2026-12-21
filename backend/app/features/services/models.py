"""Generic tables for every service: listings and bookings.

What differs per service lives in JSON: a listing's `attributes` (checked by the
service's model in the registry) and a booking's `details` (what was chosen, for
example a driver or a delivery). Stays keep their own tables.
"""

from datetime import date, datetime, timezone

from sqlalchemy import JSON, DateTime, ForeignKey, String
from sqlalchemy.orm import Mapped, mapped_column

from ...db import Base


def _now() -> datetime:
    return datetime.now(timezone.utc)


class ServiceListing(Base):
    __tablename__ = "service_listings"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    service: Mapped[str] = mapped_column(String(32), index=True)
    position: Mapped[int] = mapped_column(default=0)
    owner_id: Mapped[int | None] = mapped_column(ForeignKey("users.id"), index=True)  # the provider
    # A display name for example listings that have no account behind them.
    provider_name: Mapped[str | None] = mapped_column(String(80))
    # Text per language: {"en": ..., "ar": ..., "fr": ..., "de": ...}
    title: Mapped[dict] = mapped_column(JSON, default=dict)
    about: Mapped[dict] = mapped_column(JSON, default=dict)
    area: Mapped[dict] = mapped_column(JSON, default=dict)  # where the provider is, shown to guests
    city: Mapped[str | None] = mapped_column(String(32), index=True)
    attributes: Mapped[dict] = mapped_column(JSON, default=dict)
    price: Mapped[int | None]  # per unit of the service's pattern (a day for cars)
    photos: Mapped[list] = mapped_column(JSON, default=list)
    status: Mapped[str] = mapped_column(String(16), default="draft", index=True)  # draft, live or suspended
    lat: Mapped[float | None]
    lng: Mapped[float | None]
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_now)


class ServiceBooking(Base):
    __tablename__ = "service_bookings"

    reference: Mapped[str] = mapped_column(String(32), primary_key=True)
    service: Mapped[str] = mapped_column(String(32), index=True)
    listing_id: Mapped[str] = mapped_column(ForeignKey("service_listings.id"), index=True)
    guest_id: Mapped[int | None] = mapped_column(ForeignKey("users.id"), index=True)
    start_date: Mapped[date]
    end_date: Mapped[date]
    details: Mapped[dict] = mapped_column(JSON, default=dict)
    total: Mapped[float]
    pay_now: Mapped[float]
    pay_method: Mapped[str] = mapped_column(String(16))
    transaction_number: Mapped[str] = mapped_column(String(40), default="")
    payment_status: Mapped[str | None] = mapped_column(String(16))  # unpaid, confirmed or rejected (wallets)
    payment_checked_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))  # when an admin checked it: the host's 48 hours start then
    status: Mapped[str] = mapped_column(String(16), default="pending")  # pending, accepted, declined or cancelled
    for_name: Mapped[str | None] = mapped_column(String(80))
    for_phone: Mapped[str | None] = mapped_column(String(32))
    cancelled_by: Mapped[str | None] = mapped_column(String(8))  # guest or host
    cancelled_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    fee_refundable: Mapped[bool | None]
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_now)
