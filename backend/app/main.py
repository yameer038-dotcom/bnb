import secrets
from datetime import date

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware

from .data import BOOKING_FEE_PERCENT, CITIES, PLACES, TYPES, WALLETS
from .schemas import Booking, BookingRequest, Quote, Stay
from .search import parse_query

app = FastAPI(title="SYRIAbnb demo API")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173"],
    allow_methods=["*"],
    allow_headers=["*"],
)


def find_place(place_id: str) -> dict:
    for place in PLACES:
        if place["id"] == place_id:
            return place
    raise HTTPException(404, "place_not_found")


def make_quote(stay: Stay) -> Quote:
    """Prices are always computed here, never taken from the browser."""
    place = find_place(stay.place_id)
    nights = (stay.check_out - stay.check_in).days
    if stay.check_in < date.today():
        raise HTTPException(400, "past_date")
    if nights < 1:
        raise HTTPException(400, "bad_dates")
    if stay.guests > place["max_guests"]:
        raise HTTPException(400, "too_many_guests")
    total = nights * place["price"]
    pay_now = round(total * BOOKING_FEE_PERCENT / 100, 2)
    return Quote(
        nights=nights,
        price=place["price"],
        total=total,
        pay_now=pay_now,
        pay_on_arrival=round(total - pay_now, 2),
    )


def public(table: dict) -> dict:
    return {key: {f: v for f, v in row.items() if f != "aliases"} for key, row in table.items()}


@app.get("/api/health")
def health():
    return {"status": "ok"}


@app.get("/api/meta")
def meta():
    return {"cities": public(CITIES), "types": public(TYPES)}


@app.get("/api/places")
def places(type: str | None = None, city: str | None = None, q: str = ""):
    if q.strip():
        q_type, q_city = parse_query(q)
        if not (q_type or q_city):
            return []
        type, city = type or q_type, city or q_city
    return [p for p in PLACES if (not type or p["type"] == type) and (not city or p["city"] == city)]


@app.get("/api/places/{place_id}")
def place(place_id: str):
    return find_place(place_id)


@app.post("/api/quotes", response_model=Quote)
def quote(stay: Stay):
    return make_quote(stay)


@app.post("/api/bookings", response_model=Booking, status_code=201)
def book(request: BookingRequest):
    """Demo only: validates the request, stores nothing and charges nothing."""
    result = make_quote(request)
    number = request.transaction_number.strip()
    if request.pay_method in WALLETS and not number.isdigit():
        raise HTTPException(400, "need_transaction")
    return Booking(**result.model_dump(), reference=f"DEMO-{secrets.token_hex(3).upper()}")
