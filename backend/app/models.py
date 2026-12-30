import re
from datetime import date, datetime, timezone

from sqlalchemy import JSON, DateTime, ForeignKey, String, event
from sqlalchemy.orm import Mapped, Session, mapped_column

from .db import Base
from .locations import approx_location


_NAME_PREFIX = {"أم", "ام", "أبو", "ابو", "أبي", "عبد", "um", "umm", "oum", "abu", "abou", "abo", "abd", "abdel", "abdul", "abdal", "bint", "ibn", "ben"}


def first_name(name: str) -> str:
    """The name a guest sees: "Um Khaled", "Abu Samer", "Abdul Rahman" keep the word after the prefix (same rule as frontend/src/names.js)."""
    words = re.sub(r"\(.*?\)", "", name).split()
    if len(words) > 1 and words[0].lower() in _NAME_PREFIX:
        return f"{words[0]} {words[1]}"
    return words[0] if words else ""


class Place(Base):
    __tablename__ = "places"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    position: Mapped[int]
    type: Mapped[str] = mapped_column(String(32), index=True)
    city: Mapped[str] = mapped_column(String(32), index=True)
    price: Mapped[int | None]  # None only while a draft
    max_guests: Mapped[int]
    bedrooms: Mapped[int]
    # Text per language: {"en": ..., "ar": ..., "fr": ..., "de": ...}
    name: Mapped[dict] = mapped_column(JSON)
    where: Mapped[dict] = mapped_column(JSON)
    about: Mapped[dict] = mapped_column(JSON)
    amenities: Mapped[list] = mapped_column(JSON, default=list)
    photos: Mapped[list] = mapped_column(JSON, default=list)  # file names, cover first
    status: Mapped[str] = mapped_column(String(16), default="live", index=True)  # draft, live or suspended (by an admin)
    was_live: Mapped[bool | None] = mapped_column(default=None)  # shown to guests at least once: its address is then a checked one (BE3-06)
    owner_id: Mapped[int | None] = mapped_column(ForeignKey("users.id"), index=True)
    # Pricing rules and day use (see app/features/calendar.py). None means not set.
    weekend_price: Mapped[int | None]  # Friday and Saturday nights
    min_nights: Mapped[int | None]
    day_use_price: Mapped[int | None]  # set when the place offers day use
    day_start: Mapped[str | None] = mapped_column(String(5))  # "10:00"
    day_end: Mapped[str | None] = mapped_column(String(5))  # "20:00"
    # Kept up to date when a review is added (app/features/reviews.py); None before any review.
    rating: Mapped[float | None]
    review_count: Mapped[int | None]
    # Power and water (None when the host has not said).
    power_hours: Mapped[int | None]  # hours of grid electricity a day, 0 to 24
    generator: Mapped[bool | None]
    water_tank: Mapped[bool | None]
    heating: Mapped[str | None] = mapped_column(String(8))  # none, electric, diesel, wood or gas
    families_only: Mapped[bool | None]
    # A lift, or a home on the ground floor: for someone who cannot take stairs. None when the host has not said.
    lift_or_ground: Mapped[bool | None]
    # House rules: the cancellation rule the host picked, times, and rules for guests.
    cancel_rule: Mapped[str | None] = mapped_column(String(10))  # flexible, moderate (the default) or firm
    check_in_time: Mapped[str | None] = mapped_column(String(5))  # "14:00" by default
    check_out_time: Mapped[str | None] = mapped_column(String(5))  # "12:00" by default
    smoking: Mapped[bool | None]
    parties: Mapped[bool | None]
    quiet_hours: Mapped[str | None] = mapped_column(String(11))  # "23:00-08:00"
    house_rules: Mapped[dict | None] = mapped_column(JSON)  # free text per language

    @property
    def host_tick(self) -> dict | None:
        """The host's verified tick for guests: since when, what was checked. None when not verified."""
        return _host_facts(self)["tick"]

    @property
    def host_first_name(self) -> str | None:
        return _host_facts(self)["first_name"]

    @property
    def location(self) -> tuple[float, float]:
        """Approximate map position, worked out from the city and area."""
        return approx_location(self.id, self.city, self.where)

    @property
    def lat(self) -> float:
        return self.location[0]

    @property
    def lng(self) -> float:
        return self.location[1]


def _host_facts(place) -> dict:
    """The host's tick and first name, looked up once per host for a whole list of places (not once per
    place). The cache lives on the database session, so it covers one request, and is cleared on commit."""
    from sqlalchemy.orm import object_session

    from .features.verification import public_tick

    session = object_session(place)
    if session is None or not place.owner_id:
        return {"tick": None, "first_name": None}
    cache = session.info.setdefault("host_facts", {})
    if place.owner_id not in cache:
        owner = session.get(User, place.owner_id)
        first = first_name(owner.name) if owner and owner.name else None
        cache[place.owner_id] = {"tick": public_tick(session, place.owner_id), "first_name": first}
    return cache[place.owner_id]


@event.listens_for(Session, "after_commit")
@event.listens_for(Session, "after_rollback")
def _forget_host_facts(session) -> None:
    session.info.pop("host_facts", None)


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
    status: Mapped[str] = mapped_column(String(16), default="pending")  # pending, accepted, declined or cancelled
    # unpaid, confirmed or rejected by an admin; None (older rows) means unpaid. Card stays simulated.
    payment_status: Mapped[str | None] = mapped_column(String(16))
    payment_checked_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))  # when an admin confirmed or rejected it: the host's 48 hours start then
    cancelled_by: Mapped[str | None] = mapped_column(String(8))  # guest or host
    cancelled_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    fee_refundable: Mapped[bool | None]  # set when cancelled; the demo only records it
    guest_id: Mapped[int | None] = mapped_column(ForeignKey("users.id"), index=True)
    # "day" for day use (check_out is then the next day); None or "night" for a stay.
    kind: Mapped[str | None] = mapped_column(String(8))
    # Set when the request was made for someone else.
    for_name: Mapped[str | None] = mapped_column(String(80))
    for_phone: Mapped[str | None] = mapped_column(String(32))
    # The home's cancellation rule when this was booked: what the guest was promised stays, whatever the host changes later.
    cancel_rule: Mapped[str | None] = mapped_column(String(10))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc))


class User(Base):
    __tablename__ = "users"

    id: Mapped[int] = mapped_column(primary_key=True)
    email: Mapped[str] = mapped_column(String(254), unique=True)
    name: Mapped[str] = mapped_column(String(80))
    role: Mapped[str] = mapped_column(String(8))  # guest, host or admin
    phone: Mapped[str | None] = mapped_column(String(32))
    phone_verified: Mapped[bool | None] = mapped_column(default=False)
    password_hash: Mapped[str] = mapped_column(String(200))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc))
    # The privacy policy and terms the person accepted when signing up: which version, and when.
    terms_version: Mapped[str | None] = mapped_column(String(16))
    terms_accepted_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))


class AuthSession(Base):
    """A signed-in browser. Only a hash of its cookie token is stored."""

    __tablename__ = "sessions"

    token_hash: Mapped[str] = mapped_column(String(64), primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    expires_at: Mapped[datetime] = mapped_column(DateTime)

    @staticmethod
    def now() -> datetime:
        """Naive UTC, which is how SQLite gives datetimes back."""
        return datetime.now(timezone.utc).replace(tzinfo=None)
