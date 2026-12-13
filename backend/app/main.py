import os
import secrets
from contextlib import asynccontextmanager
from datetime import date

from fastapi import Depends, FastAPI, HTTPException, Request, Response
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from .availability import is_taken
from .auth import check_login, end_session, hash_password, optional_user, require_user, start_session
from .data import BOOKING_FEE_PERCENT, CITIES, TYPES, WALLETS
from .db import get_db, init_db
from .models import BookingRecord, Place, User
from .schemas import Booking, BookingRequest, Login, PlaceOut, Quote, Signup, Stay, UserOut
from .host import router as host_router
from .photos import router as photos_router
from .storage import uploads_dir
from .requests import router as requests_router
from .search import normalize, parse_query
from .ai_search import understand
from .static_site import mount_frontend
from .features import load_features
from .filters import apply_list, apply_query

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
app.include_router(host_router)
app.include_router(photos_router)
app.mount("/uploads", StaticFiles(directory=uploads_dir()), name="uploads")
app.include_router(requests_router)


def find_place(db: Session, place_id: str) -> Place:
    """A place guests may see and book."""
    place = db.get(Place, place_id)
    if place is None or place.status != "live":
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
    if is_taken(db, place.id, stay.check_in, stay.check_out):
        raise HTTPException(409, "dates_taken")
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
def places(request: Request, type: str | None = None, city: str | None = None, q: str = "", db: Session = Depends(get_db)):
    if q.strip():
        q_type, q_city = parse_query(q)
        if not (q_type or q_city):
            return []
        type, city = type or q_type, city or q_city
    query = select(Place).where(Place.status == "live").order_by(Place.position)
    if type:
        query = query.where(Place.type == type)
    if city:
        query = query.where(Place.city == city)
    params = dict(request.query_params)
    return apply_list(list(db.scalars(apply_query(query, params))), params)


@app.get("/api/search")
def search(request: Request, q: str, db: Session = Depends(get_db)):
    """Search in plain language. Free rules for short searches, Claude Haiku for longer ones."""
    result = understand(q)
    if result.service != "stays":
        return {"service": result.service, "source": result.source, "filters": result.filters.model_dump(), "places": []}
    f = result.filters
    query = select(Place).where(Place.status == "live")
    if f.type:
        query = query.where(Place.type == f.type)
    if f.city:
        query = query.where(Place.city == f.city)
    if f.guests:
        query = query.where(Place.max_guests >= f.guests)
    if f.min_bedrooms:
        query = query.where(Place.bedrooms >= f.min_bedrooms)
    if f.max_price:
        query = query.where(Place.price <= f.max_price)
    params = dict(request.query_params)
    query = apply_query(query.order_by(Place.position), params)
    found = apply_list([p for p in db.scalars(query) if set(f.amenities) <= set(p.amenities)], params)

    # Places whose text mentions the other wishes come first.
    words = [normalize(w) for w in f.keywords if w.strip()]
    def matches(p: Place) -> int:
        text = normalize(" ".join(str(v) for field in (p.name, p.where, p.about) for v in field.values()))
        return sum(w in text for w in words)
    # "Cheap" means lowest price first; otherwise the best text matches first.
    cheap = "cheap" in words
    found.sort(key=lambda p: (-matches(p), p.price if cheap else 0))
    return {
        "service": "stays",
        "source": result.source,
        "filters": f.model_dump(),
        "places": [PlaceOut.model_validate(p).model_dump() for p in found],
    }


@app.get("/api/places/{place_id}", response_model=PlaceOut)
def place(place_id: str, db: Session = Depends(get_db)):
    return find_place(db, place_id)


@app.post("/api/quotes", response_model=Quote)
def quote(stay: Stay, db: Session = Depends(get_db)):
    return make_quote(db, stay)


@app.post("/api/bookings", response_model=Booking, status_code=201)
def book(request: BookingRequest, db: Session = Depends(get_db), user: User | None = Depends(optional_user)):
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
        guest_id=user.id if user else None,
    )
    db.add(record)
    db.commit()
    return Booking(**result.model_dump(), reference=record.reference, status=record.status)


@app.post("/api/auth/signup", response_model=UserOut, status_code=201)
def signup(body: Signup, response: Response, db: Session = Depends(get_db)):
    user = User(email=body.email, name=body.name.strip(), role=body.role, password_hash=hash_password(body.password))
    db.add(user)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(409, "email_taken")
    start_session(db, response, user)
    return user


@app.post("/api/auth/login", response_model=UserOut)
def login(body: Login, response: Response, db: Session = Depends(get_db)):
    user = check_login(db, body.email, body.password)
    if user is None:
        raise HTTPException(401, "bad_login")
    start_session(db, response, user)
    return user


@app.post("/api/auth/logout", status_code=204)
def logout(request: Request, response: Response, db: Session = Depends(get_db)):
    end_session(db, request, response)


@app.get("/api/auth/me", response_model=UserOut)
def me(user: User = Depends(require_user)):
    return user


load_features(app)

# Last, so every API route above wins over the frontend's catch-all page route.
mount_frontend(app)
