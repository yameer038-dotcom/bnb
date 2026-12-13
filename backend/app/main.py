import os
import secrets
from contextlib import asynccontextmanager
from datetime import date

from fastapi import Depends, FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import select
from sqlalchemy.orm import Session

from .data import BOOKING_FEE_PERCENT, CITIES, TYPES, WALLETS
from .db import get_db, init_db
from .models import BookingRecord, Place
from .schemas import Booking, BookingRequest, PlaceOut, Quote, Stay
from .search import parse_query
from .static_site import mount_frontend

@asynccontextmanager
async def lifespan(app: FastAPI):
    init_db()
    yield


app = FastAPI(title="SYRIAbnb demo API", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[o.strip() for o in os.environ.get("CORS_ORIGINS", "http://localhost:5173").split(",") if o.strip()],
    allow_methods=["*"],
    allow_headers=["*"],
)


def find_place(db: Session, place_id: str) -> Place:
    place = db.get(Place, place_id)
    if place is None:
        raise HTTPException(404, "place_not_found")
    return place


def make_quote(db: Session, stay: Stay) -> Quote:
    """Prices are always computed here, never taken from the browser."""
    place = find_place(db, stay.place_id)
    nights = (stay.check_out - stay.check_in).days
    if stay.check_in < date.today():
        raise HTTPException(400, "past_date")
    if nights < 1:
        raise HTTPException(400, "bad_dates")
    if stay.guests > place.max_guests:
        raise HTTPException(400, "too_many_guests")
    total = nights * place.price
    pay_now = round(total * BOOKING_FEE_PERCENT / 100, 2)
    return Quote(
        nights=nights,
        price=place.price,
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


@app.get("/api/places", response_model=list[PlaceOut])
def places(type: str | None = None, city: str | None = None, q: str = "", db: Session = Depends(get_db)):
    if q.strip():
        q_type, q_city = parse_query(q)
        if not (q_type or q_city):
            return []
        type, city = type or q_type, city or q_city
    query = select(Place).order_by(Place.position)
    if type:
        query = query.where(Place.type == type)
    if city:
        query = query.where(Place.city == city)
    return db.scalars(query).all()


@app.get("/api/places/{place_id}", response_model=PlaceOut)
def place(place_id: str, db: Session = Depends(get_db)):
    return find_place(db, place_id)


@app.post("/api/quotes", response_model=Quote)
def quote(stay: Stay, db: Session = Depends(get_db)):
    return make_quote(db, stay)


@app.post("/api/bookings", response_model=Booking, status_code=201)
def book(request: BookingRequest, db: Session = Depends(get_db)):
    """Save a pending request. Demo only: nothing is charged."""
    result = make_quote(db, request)
    wallet = request.pay_method in WALLETS
    number = request.transaction_number.strip() if wallet else ""
    if wallet and not number.isdigit():
        raise HTTPException(400, "need_transaction")
    record = BookingRecord(
        reference=f"DEMO-{secrets.token_hex(6).upper()}",
        place_id=request.place_id,
        check_in=request.check_in,
        check_out=request.check_out,
        guests=request.guests,
        pay_method=request.pay_method,
        transaction_number=number,
        total=result.total,
        pay_now=result.pay_now,
        status="pending",
    )
    db.add(record)
    db.commit()
    return Booking(**result.model_dump(), reference=record.reference, status=record.status)


# Last, so every API route above wins over the frontend's catch-all page route.
mount_frontend(app)
