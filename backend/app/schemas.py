from datetime import date
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator

PayMethod = Literal["shamcash", "syriatel", "mtn", "card"]
Email = Field(min_length=3, max_length=254)


def _clean_email(value: str) -> str:
    value = value.strip().lower()
    local, _, domain = value.partition("@")
    if not local or "." not in domain or " " in value or domain.startswith(".") or domain.endswith("."):
        raise ValueError("bad_email")
    return value


class Login(BaseModel):
    email: str = Email
    password: str = Field(max_length=200)

    _email = field_validator("email")(_clean_email)


class Signup(Login):
    password: str = Field(min_length=8, max_length=200)
    name: str = Field(min_length=1, max_length=80)
    role: Literal["guest", "host"]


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
    price: int
    max_guests: int
    bedrooms: int
    name: dict[str, str]
    where: dict[str, str]
    about: dict[str, str]


class Stay(BaseModel):
    place_id: str
    check_in: date
    check_out: date
    guests: int = Field(ge=1)


class BookingRequest(Stay):
    pay_method: PayMethod
    transaction_number: str = Field("", max_length=40)


class Quote(BaseModel):
    nights: int
    price: int
    total: float
    pay_now: float
    pay_on_arrival: float


class Booking(Quote):
    reference: str
    status: str
    demo: bool = True
