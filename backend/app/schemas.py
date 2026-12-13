from datetime import date
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

PayMethod = Literal["shamcash", "syriatel", "mtn", "card"]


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
