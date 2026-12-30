import re
from datetime import date
from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field, StringConstraints, field_validator, model_validator

from .data import AMENITIES, CITIES, HEATING, TYPES

PayMethod = Literal["shamcash", "syriatel", "mtn", "card"]
Email = Field(min_length=3, max_length=254)


def _clean_email(value: str) -> str:
    value = value.strip().lower()
    # One @, no space or control character (a line break would break the mail header), a dot in the domain, no empty part.
    if not re.fullmatch(r"[^\s@\x00-\x1f]+@[^\s@.]+(?:\.[^\s@.]+)+", value):
        raise ValueError("bad_email")
    return value


class Login(BaseModel):
    email: str = Email
    password: str = Field(max_length=200)

    _email = field_validator("email")(_clean_email)


class Signup(Login):
    password: str = Field(min_length=8, max_length=200)
    name: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=80)]
    role: Literal["guest", "host"]
    accept_terms: bool = False  # the tick next to the terms and privacy policy


class UserOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    email: str
    name: str
    role: str


class PlaceOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    type: str
    city: str
    price: int | None
    max_guests: int
    bedrooms: int
    name: dict[str, str]
    where: dict[str, str]
    about: dict[str, str]
    amenities: list[str]
    lat: float
    lng: float
    status: str
    photos: list[str]
    weekend_price: int | None = None
    min_nights: int | None = None
    day_use_price: int | None = None
    day_start: str | None = None
    day_end: str | None = None
    # Only filled in for searches with dates: the price of the whole stay.
    stay_total: float | None = None
    stay_nights: int | None = None
    rating: float | None = None
    review_count: int = 0

    @field_validator("review_count", mode="before")
    @classmethod
    def _count(cls, value: int | None) -> int:
        return value or 0
    power_hours: int | None = None
    generator: bool | None = None
    water_tank: bool | None = None
    heating: str | None = None
    families_only: bool | None = None
    lift_or_ground: bool | None = None
    cancel_rule: str = "moderate"
    check_in_time: str = "14:00"
    check_out_time: str = "12:00"
    smoking: bool = False
    parties: bool = False
    quiet_hours: str | None = None
    house_rules: dict[str, str] = {}
    host_tick: dict | None = None
    host_first_name: str | None = None

    @field_validator("cancel_rule", "check_in_time", "check_out_time", "smoking", "parties", "house_rules", mode="before")
    @classmethod
    def _house_defaults(cls, value, info):
        defaults = {"cancel_rule": "moderate", "check_in_time": "14:00", "check_out_time": "12:00",
                    "smoking": False, "parties": False, "house_rules": {}}
        return defaults[info.field_name] if value is None else value

    @field_validator("photos")
    @classmethod
    def _urls(cls, names: list[str]) -> list[str]:
        return [f"/uploads/{name}" for name in names]


class Stay(BaseModel):
    place_id: str
    check_in: date
    # Not needed for day use, which is one date (check_in).
    check_out: date | None = None
    guests: int = Field(ge=1)
    kind: Literal["night", "day"] = "night"


class BookingRequest(Stay):
    pay_method: PayMethod
    transaction_number: str = Field("", max_length=40)
    # Booking for someone else: their name and phone.
    for_name: str = Field("", max_length=80)
    for_phone: str = Field("", max_length=32)


class NightPrice(BaseModel):
    date: date
    price: int
    rate: Literal["base", "weekend", "season", "day"]


class Quote(BaseModel):
    nights: int
    price: int
    total: float
    pay_now: float
    pay_on_arrival: float
    kind: Literal["night", "day"] = "night"
    breakdown: list[NightPrice] = []
    day_start: str | None = None
    day_end: str | None = None


class Booking(Quote):
    reference: str
    status: str
    demo: bool = True


Lang = Literal["en", "ar", "fr", "de"]
PlaceType = Literal[tuple(TYPES)]
City = Literal[tuple(CITIES)]
Amenity = Literal[AMENITIES]
Hour = Annotated[str, StringConstraints(pattern=r"^([01][0-9]|2[0-3]):[0-5][0-9]$")]
Heating = Literal[HEATING]


def _texts(max_length: int):
    text = Annotated[str, StringConstraints(strip_whitespace=True, max_length=max_length)]
    return dict[Lang, text]


def _drop_empty(value: dict) -> dict:
    return {lang: text for lang, text in value.items() if text}


class PlaceIn(BaseModel):
    """What a host may set. Everything is optional while the place is a draft."""

    model_config = ConfigDict(extra="forbid")

    type: PlaceType | None = None
    city: City | None = None
    price: int | None = Field(None, ge=1, le=100_000)
    max_guests: int = Field(2, ge=1, le=50)
    bedrooms: int = Field(1, ge=0, le=30)
    name: _texts(80) = {}
    where: _texts(80) = {}
    about: _texts(2000) = {}
    amenities: list[Amenity] = []
    weekend_price: int | None = Field(None, ge=1, le=100_000)
    min_nights: int | None = Field(None, ge=1, le=60)
    day_use_price: int | None = Field(None, ge=1, le=100_000)
    day_start: Hour | None = None
    day_end: Hour | None = None

    @model_validator(mode="after")
    def _hours(self):
        if self.day_start and self.day_end and self.day_start >= self.day_end:
            raise ValueError("bad_hours")
        return self
    power_hours: int | None = Field(None, ge=0, le=24)
    generator: bool | None = None
    water_tank: bool | None = None
    heating: Heating | None = None
    families_only: bool | None = None
    lift_or_ground: bool | None = None
    cancel_rule: Literal["flexible", "moderate", "firm"] = "moderate"
    check_in_time: Hour = "14:00"
    check_out_time: Hour = "12:00"
    smoking: bool = False
    parties: bool = False
    quiet_hours: Annotated[str, StringConstraints(pattern=r"^([01]\d|2[0-3]):[0-5]\d-([01]\d|2[0-3]):[0-5]\d$")] | None = None
    house_rules: _texts(500) = {}

    _clean_rules = field_validator("house_rules")(lambda value: {k: v for k, v in value.items() if v and v.strip()})

    _clean = field_validator("name", "where", "about")(_drop_empty)
    _unique = field_validator("amenities")(lambda value: list(dict.fromkeys(value)))
