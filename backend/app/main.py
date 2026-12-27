from . import settings  # noqa: F401  (loads backend/.env first)
import asyncio
import mimetypes
import os
import secrets
from contextlib import asynccontextmanager
from datetime import date, datetime, timedelta, timezone

from fastapi.responses import JSONResponse
from fastapi import Depends, FastAPI, HTTPException, Request, Response
from fastapi.middleware.cors import CORSMiddleware
from fastapi.middleware.gzip import GZipMiddleware
from fastapi.staticfiles import StaticFiles
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from .clock import syria_today
from .availability import accept_lock, is_taken
from .expiry import run_forever, run_outbox_forever
from .legal import TERMS_VERSION
from .ratelimit import current_ip, require
from .booking_rules import _DIGITS, clean_number, pending_requests_like, refuse_own_listing, refuse_too_far, refuse_used_number
from .auth import check_login, end_session, hash_password, optional_user, require_user, start_session
from .data import BOOKING_FEE_PERCENT, CITIES, TYPES, WALLETS
from .db import get_db, init_db
from .models import BookingRecord, Place, User
from .schemas import Booking, BookingRequest, Login, NightPrice, PlaceOut, Quote, Signup, Stay, UserOut
from .host import router as host_router
from .photos import router as photos_router
from .storage import uploads_dir
from .requests import router as requests_router
from .search import normalize, parse_query
from .ai_search import understand
from .static_site import mount_frontend
from .features import load_features
from .filters import apply_list, apply_query, number
from .features.calendar import is_blocked, nightly_prices
from .features.day_use import offers_day_use

@asynccontextmanager
async def lifespan(app: FastAPI):
    init_db()
    closer = asyncio.create_task(run_forever())  # closes requests nobody answered (app/expiry.py)
    sender = asyncio.create_task(run_outbox_forever())  # sends alerts that failed the first time
    yield
    closer.cancel()
    sender.cancel()


def api_docs_urls() -> dict:
    """The interactive API pages (/docs, /redoc, /openapi.json) help developers but show attackers
    every route. API_DOCS=off hides them; the Docker image sets that."""
    if os.environ.get("API_DOCS", "on").lower() == "off":
        return {"docs_url": None, "redoc_url": None, "openapi_url": None}
    return {}


app = FastAPI(title="SYRIAbnb demo API", lifespan=lifespan, **api_docs_urls())

SECURE = os.environ.get("SECURE_COOKIES") == "1"
if os.environ.get("APP_ENV") == "production" and not SECURE:
    raise RuntimeError("APP_ENV=production needs SECURE_COOKIES=1, or sign-in cookies travel over plain HTTP")
if os.environ.get("APP_ENV") == "production":
    from .features.notify import check_ready_for_production

    check_ready_for_production()  # NOTIFY_BACKEND=live with at least one channel set up (OPS-01)


@app.middleware("http")
async def guard_every_request(request: Request, call_next):
    """Keep the caller's address for the rate limits (app/ratelimit.py) and add the security headers."""
    current_ip.set(request.client.host if request.client else "unknown")
    response = await call_next(request)
    if request.url.path.startswith(("/api/medical", "/api/admin/medical")):  # health data: no cache keeps it
        response.headers.setdefault("Cache-Control", "no-store")
    response.headers.setdefault("X-Content-Type-Options", "nosniff")
    response.headers.setdefault("Referrer-Policy", "strict-origin-when-cross-origin")
    response.headers.setdefault("X-Frame-Options", "DENY")
    # Only rules that cannot break pages: no framing, no plugins, no changed base address, forms stay on this site.
    response.headers.setdefault("Content-Security-Policy", "frame-ancestors 'none'; object-src 'none'; base-uri 'self'; form-action 'self'")
    if SECURE:
        response.headers.setdefault("Strict-Transport-Security", "max-age=31536000")
    return response


app.add_middleware(GZipMiddleware, minimum_size=1000)
app.add_middleware(
    CORSMiddleware,
    allow_origins=[o.strip() for o in os.environ.get("CORS_ORIGINS", "http://localhost:5173").split(",") if o.strip()],
    allow_methods=["*"],
    allow_headers=["*"],
)
app.include_router(host_router)
app.include_router(photos_router)
mimetypes.add_type("image/webp", ".webp")  # Windows does not know it


class UploadFiles(StaticFiles):
    """Photo names are random and never reused, so browsers may keep them for a year."""

    async def get_response(self, path, scope):
        response = await super().get_response(path, scope)
        if response.status_code == 200:
            response.headers["Cache-Control"] = "public, max-age=31536000, immutable"
        return response


app.mount("/uploads", UploadFiles(directory=uploads_dir()), name="uploads")
app.include_router(requests_router)


def find_place(db: Session, place_id: str) -> Place:
    """A place guests may see and book."""
    place = db.get(Place, place_id)
    if place is None or place.status != "live":
        raise HTTPException(404, "place_not_found")
    return place


MAX_NIGHTS = 90  # one stay; the server builds a price for every night, so an endless stay would pin it (MON-03)


def refuse_unreasonable_dates(start: date, end: date | None = None) -> None:
    refuse_too_far(start)
    if end is not None and (end - start).days > MAX_NIGHTS:
        raise HTTPException(400, "stay_too_long")


def make_quote(db: Session, stay: Stay, ignore: str | None = None) -> Quote:
    """Prices are always computed here, never taken from the browser."""
    place = find_place(db, stay.place_id)
    if stay.check_in < syria_today():
        raise HTTPException(400, "past_date")
    refuse_unreasonable_dates(stay.check_in, stay.check_out if stay.kind != "day" else None)
    if stay.guests > place.max_guests:
        raise HTTPException(400, "too_many_guests")
    if stay.kind == "day":
        if not offers_day_use(place):
            raise HTTPException(400, "no_day_use")
        # One date; stored and checked as the span to the next day.
        start, end = stay.check_in, stay.check_in + timedelta(days=1)
        breakdown = [NightPrice(date=start, price=place.day_use_price, rate="day")]
        price = place.day_use_price
    else:
        if stay.check_out is None or stay.check_out <= stay.check_in:
            raise HTTPException(400, "bad_dates")
        start, end = stay.check_in, stay.check_out
        if (end - start).days < (place.min_nights or 1):
            raise HTTPException(400, "min_nights")
        breakdown = nightly_prices(db, place, start, end)
        price = place.price
    if is_blocked(db, place.id, start, end):
        raise HTTPException(409, "dates_blocked")
    if is_taken(db, place.id, start, end, ignore=ignore):
        raise HTTPException(409, "dates_taken")
    total = sum(n.price for n in breakdown)
    pay_now = round(total * BOOKING_FEE_PERCENT / 100, 2)
    return Quote(
        nights=0 if stay.kind == "day" else len(breakdown),
        price=price,
        total=total,
        pay_now=pay_now,
        pay_on_arrival=round(total - pay_now, 2),
        kind=stay.kind,
        breakdown=breakdown,
        day_start=place.day_start if stay.kind == "day" else None,
        day_end=place.day_end if stay.kind == "day" else None,
    )


def someone_else(request: BookingRequest) -> tuple[str | None, str | None]:
    """The name and phone of the person the booking is for, if not the booker."""
    name, phone = request.for_name.strip(), request.for_phone.strip()
    if not (name or phone):
        return None, None
    if not (name and phone):
        raise HTTPException(400, "need_guest_details")
    from .features.handover import international_digits

    digits = phone.removeprefix("+").replace(" ", "").replace("-", "").translate(_DIGITS)
    if not (digits.isascii() and digits.isdigit() and 6 <= len(digits) <= 15):  # "²" is a digit to Python, not to a phone
        raise HTTPException(400, "bad_phone")
    if international_digits(phone) is None:  # a leading 0 that is not a Syrian mobile: which country?
        raise HTTPException(400, "phone_country_needed")
    return name, phone


def with_totals(db: Session, places: list[Place], params: dict) -> list[Place]:
    """For searches with dates: add each place's price for the whole stay, computed
    exactly like a booking. Places that can't be booked for those dates are left out."""
    check_in, check_out = params.get("check_in"), params.get("check_out")
    if not (check_in and check_out):
        return places
    try:
        start, end = date.fromisoformat(check_in), date.fromisoformat(check_out)
    except ValueError:
        raise HTTPException(400, "bad_dates")
    if start < syria_today():
        raise HTTPException(400, "past_date")
    if end <= start:
        raise HTTPException(400, "bad_dates")
    refuse_unreasonable_dates(start, end)
    guests = number(params, "guests") or 1
    priced = []
    for place in places:
        try:
            quote = make_quote(db, Stay(place_id=place.id, check_in=start, check_out=end, guests=max(guests, 1)))
        except HTTPException:
            continue
        place.stay_total, place.stay_nights = quote.total, quote.nights
        priced.append(place)
    return priced


def public(table: dict) -> dict:
    return {key: {f: v for f, v in row.items() if f != "aliases"} for key, row in table.items()}


@app.exception_handler(OverflowError)
async def _number_too_big(request, exc):
    """An id like 99999999999999999999 in an address does not exist: 404, not a 500 from the database driver (BE4-21)."""
    return JSONResponse({"detail": "not_found"}, status_code=404)


@app.exception_handler(UnicodeEncodeError)
async def _lone_surrogate(request, exc):
    """JSON may carry a half of an emoji (\\ud800) that cannot be written as text: refuse it instead of a 500 (BE3-09)."""
    return JSONResponse({"detail": "bad_text"}, status_code=422)


@app.api_route("/api/health", methods=["GET", "HEAD"])
def health():
    return {"status": "ok"}


@app.get("/api/meta")
def meta():
    from .locations import CITY_CENTRES

    cities = public(CITIES)
    for key, row in cities.items():
        row["centre"] = CITY_CENTRES.get(key)  # [lat, lng], for "about 2 km from the centre"
    # The other names people type for each ("sham", "beach"), for the search box on the choice page.
    aliases = {"cities": {k: row["aliases"] for k, row in CITIES.items()}, "types": {k: row["aliases"] for k, row in TYPES.items()}}
    return {"cities": cities, "types": public(TYPES), "aliases": aliases}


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
    return with_totals(db, apply_list(list(db.scalars(apply_query(query, params))), params), params)


@app.get("/api/search")
def search(request: Request, q: str, db: Session = Depends(get_db)):
    """Search in plain language. Free rules for short searches, Claude Haiku for longer ones."""
    result = understand(q)
    if result.service != "stays":
        return {"service": result.service, "source": result.source, "filters": result.filters.model_dump(), "places": []}
    f = result.filters
    params = dict(request.query_params)

    def find(f):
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
        query = apply_query(query.order_by(Place.position), params)
        # Only places that can be booked on the chosen dates count: otherwise "nothing matched X" is followed by an empty list (BE3-21).
        return with_totals(db, apply_list([p for p in db.scalars(query) if set(f.amenities) <= set(p.amenities)], params), params)

    found = find(f)
    # Nothing matched every wish: say which wish to let go, and show what is left without it (so the person is
    # not left with an empty page and no idea why). Dropped one at a time, the least important first.
    relaxed: list[str] = []
    if not found:
        wishes = [("amenities", []), ("max_price", None), ("min_bedrooms", None), ("guests", None), ("type", None)]
        loosened = f
        for field, empty in wishes:
            if getattr(loosened, field):
                loosened = loosened.model_copy(update={field: empty})
                relaxed.append(field)
                found = find(loosened)
                if found:
                    break
        if not found:
            relaxed = []

    # Places whose text mentions the other wishes come first.
    words = [normalize(w) for w in f.keywords if w.strip()]
    def matches(p: Place) -> int:
        text = normalize(" ".join(str(v) for field in (p.name, p.where, p.about) for v in field.values()))
        return sum(w in text for w in words)
    # "Cheap" means lowest price first; otherwise the best text matches first.
    cheap = "cheap" in words
    found.sort(key=lambda p: (-matches(p), getattr(p, "stay_total", p.price) if cheap else 0))
    return {
        "service": "stays",
        "source": result.source,
        "filters": f.model_dump(),
        "relaxed": relaxed,  # the wishes nothing matched, dropped to show something (empty when everything matched)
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
    if user is None:
        raise HTTPException(401, "sign_in")  # an answer has to reach someone (PROD-04)
    require("booking", user, per_user=20, per_ip=40)
    for_name, for_phone = someone_else(request)
    try:
        result = make_quote(db, request)
    except HTTPException as error:
        # A retry after the host accepted: the dates are taken by THIS booking. Say so, not "dates taken" (BE3-20).
        mine = db.scalar(select(BookingRecord).where(
            BookingRecord.guest_id == user.id, BookingRecord.status == "accepted", BookingRecord.place_id == request.place_id,
            BookingRecord.check_in == request.check_in, BookingRecord.guests == request.guests, BookingRecord.pay_method == request.pay_method,
            BookingRecord.kind == request.kind, BookingRecord.for_name.is_(for_name) if for_name is None else BookingRecord.for_name == for_name))
        if error.detail != "dates_taken" or mine is None:
            raise
        return Booking(**make_quote(db, request, ignore=mine.reference).model_dump(), reference=mine.reference, status=mine.status)
    wallet = request.pay_method in WALLETS
    number = clean_number(request.transaction_number) if wallet else ""
    if wallet and not number:
        raise HTTPException(400, "need_transaction")
    booked_place = db.get(Place, request.place_id)
    refuse_own_listing(booked_place.owner_id, user)
    place_rule = booked_place.cancel_rule or "moderate"
    check_out = result.breakdown[-1].date + timedelta(days=1)
    with accept_lock:  # the check and the save together: two identical requests at once make one booking (BE3-03)
        for first in pending_requests_like(db, BookingRecord, user, place_id=request.place_id, check_in=request.check_in,
                                           check_out=check_out, pay_method=request.pay_method, guests=request.guests,
                                           total=result.total):
            # The same request sent again (a lost answer) keeps the first. A different transfer number or phone, or a
            # first number the admin rejected, is a correction: it must not be thrown away (BE3-04).
            if first.for_name == for_name and first.kind == request.kind:
                if first.transaction_number != number or (first.for_phone or None) != (for_phone or None) or first.payment_status == "rejected":
                    # A correction: the number (or phone) the guest means now replaces the old one on the same request, which
                    # goes back to waiting for the admin's check. The old request must not stay behind as a second one.
                    refuse_used_number(db, request.pay_method, number, user)
                    first.transaction_number, first.for_phone = number, for_phone
                    if first.payment_status == "rejected":
                        first.payment_status, first.payment_checked_at = "unpaid", None
                    db.commit()
                return Booking(**result.model_dump(), reference=first.reference, status=first.status)
        refuse_used_number(db, request.pay_method, number, user)
        record = BookingRecord(
            reference=f"DEMO-{secrets.token_hex(6).upper()}",
            place_id=request.place_id,
            check_in=request.check_in,
            check_out=check_out,
            guests=request.guests,
            pay_method=request.pay_method,
            transaction_number=number,
            total=result.total,
            pay_now=result.pay_now,
            status="pending",
            guest_id=user.id if user else None,
            kind=request.kind,
            for_name=for_name,
            for_phone=for_phone,
            cancel_rule=place_rule,
        )
        db.add(record)
        db.commit()
    return Booking(**result.model_dump(), reference=record.reference, status=record.status)


@app.post("/api/auth/signup", response_model=UserOut, status_code=201)
def signup(body: Signup, response: Response, db: Session = Depends(get_db)):
    require("signup", per_ip=20)
    if not body.accept_terms:
        raise HTTPException(400, "terms_needed")
    user = User(email=body.email, name=body.name.strip(), role=body.role, password_hash=hash_password(body.password),
                terms_version=TERMS_VERSION, terms_accepted_at=datetime.now(timezone.utc))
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


@app.post("/api/auth/become-host", response_model=UserOut)
def become_host(user: User = Depends(require_user), db: Session = Depends(get_db)):
    """A guest turns on hosting: they can then list places and offer services, and still book."""
    if user.role == "guest":
        user.role = "host"
        db.commit()
    return user


load_features(app)

# Last, so every API route above wins over the frontend's catch-all page route.
mount_frontend(app)
