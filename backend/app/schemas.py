from datetime import date
from typing import Literal

from pydantic import BaseModel, Field

PayMethod = Literal["shamcash", "syriatel", "mtn", "card"]


class Stay(BaseModel):
    place_id: str
    check_in: date
    check_out: date
    guests: int = Field(ge=1)


class BookingRequest(Stay):
    pay_method: PayMethod
    transaction_number: str = ""


class Quote(BaseModel):
    nights: int
    price: int
    total: float
    pay_now: float
    pay_on_arrival: float


class Booking(Quote):
    reference: str
    demo: bool = True
