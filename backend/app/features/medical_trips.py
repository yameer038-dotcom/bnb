"""Medical trips: pick a treatment and a clinic, get the whole trip and one total (docs/medical-trips.md).

This is an orchestrator. It asks stays and transport for what is free and what it costs, and
keeps only ids and a price snapshot: no foreign keys into them. The clinics and their prices are
made-up examples until real ones are added by an admin; none is created on the live site.
Nothing is booked or paid here. Medical reports are in medical_files.py and medical_review.py.
"""

import math
import secrets
from datetime import date, datetime, timedelta, timezone
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field, field_validator, model_serializer, model_validator
from sqlalchemy import JSON, DateTime, event, exists, func, or_, select, update
from sqlalchemy.orm import Mapped, Session, mapped_column

from ..auth import optional_user, require_admin, require_user
from ..availability import accept_lock
from ..booking_rules import _DIGITS, own_services, refuse_too_far
from ..clock import syria_today
from ..db import Base, get_db
from ..limits import MAX_ROWS
from ..models import BookingRecord, Place, User
from ..ratelimit import require
from ..schemas import City, PlaceOut, _drop_empty, _texts
from ..settings import production
from .calendar import BlockedDate
from .handover import international_digits
from .services import transport
from .services.bookings import split

guest_router = APIRouter(prefix="/api/medical", tags=["medical trips"])
admin_router = APIRouter(prefix="/api/admin/medical", dependencies=[Depends(require_admin)], tags=["medical trips"])

CHOICES = 3
MAX_WAITING = 5  # requests one person may have waiting for an answer
NONE = "none"  # "skip this part"
FRIDAY = 4


def _t(en, ar, fr, de):
    return {"en": en, "ar": ar, "fr": fr, "de": de}


PROCEDURES = {
    "dental_implants": _t("Dental implants", "زراعة الأسنان", "Implants dentaires", "Zahnimplantate"),
    "dental_veneers": _t("Veneers and crowns", "قشور وتيجان الأسنان", "Facettes et couronnes", "Veneers und Kronen"),
    "teeth_whitening": _t("Teeth cleaning and whitening", "تنظيف وتبييض الأسنان", "Détartrage et blanchiment", "Zahnreinigung und Bleaching"),
    "lasik": _t("Laser eye correction (LASIK)", "تصحيح النظر بالليزك", "Correction de la vue au laser (LASIK)", "Augenlasern (LASIK)"),
    "hair_transplant": _t("Hair transplant", "زراعة الشعر", "Greffe de cheveux", "Haartransplantation"),
    "health_checkup": _t("Full health check-up", "فحص صحي شامل", "Bilan de santé complet", "Umfassender Gesundheitscheck"),
    "dental_exam": _t("Dental examination and treatment plan", "معاينة أسنان وخطة علاج", "Examen dentaire et plan de traitement", "Zahnuntersuchung mit Behandlungsplan"),
}
ProcedureKey = Literal[tuple(PROCEDURES)]


# What a person may mention about their teeth, passed to the dentist who examines them. It decides nothing.
MENTIONS = ("root_canal", "bridge", "braces", "implants", "veneers", "whitening", "extraction", "filling")
Mention = Literal[MENTIONS]


def add_demo_exam(db: Session) -> None:
    """An example database made before the examination existed gets it on its made-up dental clinics."""
    if production():
        return
    for clinic in db.scalars(select(MedicalClinic).where(MedicalClinic.id.like("clinic-demo-%"))):
        others = [p for p in clinic.procedures if p["key"] != "dental_exam"]
        exam = next((p for p in clinic.procedures if p["key"] == "dental_exam"), None)
        dental = any(p["key"] in ("dental_implants", "dental_veneers") for p in others)
        if dental and (exam is None or exam["nights"] < 2):  # a visit on day 1 needs two nights (an early copy had one)
            clinic.procedures = [*others, {**(exam or {"key": "dental_exam", "price": 30, "visit_days": [1]}), "nights": 2}]
    db.commit()


class MedicalClinic(Base):
    __tablename__ = "medical_clinics"

    id: Mapped[str] = mapped_column(primary_key=True)
    name: Mapped[dict] = mapped_column(JSON)
    city: Mapped[str] = mapped_column(index=True)
    area: Mapped[dict] = mapped_column(JSON, default=dict)
    about: Mapped[dict] = mapped_column(JSON, default=dict)
    status: Mapped[str] = mapped_column(default="live")  # live or hidden
    procedures: Mapped[list] = mapped_column(JSON, default=list)


class MedicalTrip(Base):
    __tablename__ = "medical_trips"

    reference: Mapped[str] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(index=True)
    clinic_id: Mapped[str]
    procedure: Mapped[str]
    start_date: Mapped[date]
    end_date: Mapped[date]
    guests: Mapped[int]
    phone: Mapped[str]
    package: Mapped[dict] = mapped_column(JSON)
    total: Mapped[float]
    status: Mapped[str] = mapped_column(default="requested")  # requested, confirmed, declined, cancelled
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc))


# name (en, ar, fr, de), city, area (en, ar, fr, de), [(procedure, price, nights, visit days)]
_DEMO = [
    (("Demo Dental Centre", "مركز الأسنان التجريبي", "Centre dentaire (démo)", "Demo-Zahnzentrum"), "damascus",
     ("Mezzeh", "المزة", "Mazzé", "Mezzeh"),
     [("dental_implants", 450, 6, [1, 2, 5]), ("dental_veneers", 900, 7, [1, 4, 6]), ("teeth_whitening", 80, 2, [1]), ("dental_exam", 30, 2, [1])]),
    (("Demo Eye Clinic", "عيادة العيون التجريبية", "Clinique des yeux (démo)", "Demo-Augenklinik"), "damascus",
     ("Bab Touma", "باب توما", "Bab Touma", "Bab Tuma"),
     [("lasik", 600, 4, [1, 2, 3]), ("health_checkup", 150, 3, [1, 2])]),
    (("Demo Hair and Skin Clinic", "عيادة الشعر والجلد التجريبية", "Clinique cheveux et peau (démo)",
      "Demo-Klinik für Haar und Haut"), "damascus", ("Mezzeh", "المزة", "Mazzé", "Mezzeh"),
     [("hair_transplant", 1100, 4, [1, 3])]),
    (("Demo Aleppo Medical Centre", "مركز حلب الطبي التجريبي", "Centre médical d'Alep (démo)", "Demo-Medizinzentrum Aleppo"),
     "aleppo", ("Aziziyeh", "العزيزية", "Aziziyé", "Aziziyeh"),
     [("dental_implants", 400, 6, [1, 2, 5]), ("lasik", 550, 4, [1, 2, 3]), ("health_checkup", 120, 3, [1, 2]), ("dental_exam", 25, 2, [1])]),
    (("Demo Coast Dental Clinic", "عيادة أسنان الساحل التجريبية", "Clinique dentaire de la côte (démo)",
      "Demo-Zahnklinik an der Küste"), "latakia", ("Corniche", "الكورنيش", "Corniche", "Uferpromenade"),
     [("dental_veneers", 850, 7, [1, 4, 6]), ("teeth_whitening", 70, 2, [1]), ("dental_exam", 25, 2, [1])]),
]


@event.listens_for(MedicalClinic.__table__, "after_create")
def _demo_clinics(table, connection, **_):
    """A new clinics table starts with made-up examples, never on the live site."""
    if production():
        return
    about = _t("A made-up clinic for trying the trip builder.", "عيادة وهمية لتجربة مخطط الرحلة.",
               "Une clinique fictive pour essayer le planificateur.", "Eine erfundene Klinik zum Ausprobieren des Planers.")
    connection.execute(table.insert(), [
        {"id": f"clinic-demo-{i}", "name": _t(*name), "city": city, "area": _t(*area),
         "about": about, "status": "live",
         "procedures": [{"key": k, "price": price, "nights": nights, "visit_days": visits} for k, price, nights, visits in offered]}
        for i, (name, city, area, offered) in enumerate(_DEMO, 1)
    ])


# The catalogue (also used by the assistant)


def _clinic_out(row: MedicalClinic) -> dict:
    return {"id": row.id, "name": row.name, "city": row.city, "area": row.area or {}, "about": row.about or {},
            "procedures": row.procedures}


def clinics_for(db: Session, procedure: str | None = None, city: str | None = None) -> list[dict]:
    """Live clinics, optionally those offering a procedure or in a city."""
    query = select(MedicalClinic).where(MedicalClinic.status == "live").order_by(MedicalClinic.id)
    if city:
        query = query.where(MedicalClinic.city == city)
    rows = db.scalars(query.limit(MAX_ROWS))
    return [_clinic_out(c) for c in rows if not procedure or any(p["key"] == procedure for p in c.procedures)]


def procedures_catalogue(db: Session) -> list[dict]:
    """Procedures some live clinic offers, with the lowest price and the shortest stay."""
    clinics = clinics_for(db)
    out = []
    for key, name in PROCEDURES.items():
        offers = [p for c in clinics for p in c["procedures"] if p["key"] == key]
        if offers:
            out.append({"key": key, "name": name, "clinics": len(offers), "from_price": min(p["price"] for p in offers),
                        "nights": min(p["nights"] for p in offers)})
    return out


# The plan


def visit_dates(start: date, offsets: list[int]) -> list[date]:
    """The visit days: never a Friday, never two on one day (a moved visit pushes the next one on)."""
    out: list[date] = []
    for offset in sorted(offsets):
        day = start + timedelta(days=offset)
        if out and day <= out[-1]:
            day = out[-1] + timedelta(days=1)
        if day.weekday() == FRIDAY:
            day += timedelta(days=1)
        out.append(day)
    return out


def _km(a: tuple[float, float], b: tuple[float, float]) -> float:
    lat1, lng1, lat2, lng2 = map(math.radians, (*a, *b))
    h = math.sin((lat2 - lat1) / 2) ** 2 + math.cos(lat1) * math.cos(lat2) * math.sin((lng2 - lng1) / 2) ** 2
    return 6371 * 2 * math.asin(math.sqrt(h))


def _stays(db: Session, clinic: MedicalClinic, start: date, end: date, guests: int, chosen: str, prefer: str = "near",
           user_id: int | None = None) -> list[dict]:
    """Up to three places in the clinic's city that can be booked for these dates, the nearest first, or the cheapest with
    prefer="price"; the chosen one is always among them."""
    from ..locations import approx_location
    from ..main import with_totals  # here: main imports the features

    spot = approx_location(clinic.id, clinic.city, clinic.area)
    # The database leaves out what cannot be booked, so that only a few places are priced (this page is open to everyone).
    places = db.scalars(select(Place).where(
        Place.status == "live", Place.city == clinic.city, Place.max_guests >= guests,
        or_(Place.min_nights.is_(None), Place.min_nights <= (end - start).days),
        ~exists().where(BookingRecord.place_id == Place.id, BookingRecord.status == "accepted",
                        BookingRecord.check_in < end, BookingRecord.check_out > start),
        ~exists().where(BlockedDate.place_id == Place.id, BlockedDate.day >= start, BlockedDate.day < end),
    )).all()
    if user_id:  # nobody books their own home
        if any(p.id == chosen and p.owner_id == user_id for p in places):
            raise HTTPException(403, "own_listing")
        places = [p for p in places if p.owner_id != user_id]
    near = sorted(((_km(spot, (p.lat, p.lng)) if p.lat is not None else 999.0, p) for p in places), key=lambda x: (x[0], x[1].id))
    dates = {"check_in": start.isoformat(), "check_out": end.isoformat(), "guests": str(guests)}

    def priced(distance: float, place: Place) -> dict | None:
        if not with_totals(db, [place], dates):
            return None
        return {**PlaceOut.model_validate(place).model_dump(), "distance_km": round(distance, 1)}

    if prefer == "price":  # every free place in the city has to be priced to know the cheapest
        rows = [row for distance, place in near if (row := priced(distance, place))]
        near = [(row["distance_km"], next(p for _, p in near if p.id == row["id"]))
                for row in sorted(rows, key=lambda row: (row["stay_total"], row["distance_km"], row["id"]))[:CHOICES]] + near
    found = []
    for distance, place in near:
        if place.id in [p["id"] for p in found]:
            continue
        row = priced(distance, place)
        if row:
            found.append(row)
        if len(found) == CHOICES:
            break
    if chosen and chosen != NONE and chosen not in [p["id"] for p in found]:
        row = next((priced(d, p) for d, p in near if p.id == chosen), None)
        if row is None:
            raise HTTPException(409, "stay_not_available")
        found = sorted(found[:CHOICES - 1] + [row], key=lambda p: p["stay_total" if prefer == "price" else "distance_km"])
    return found


def _rides(db: Session, start: str, end: str, guests: int, chosen: str, own: set[str]) -> tuple[list[dict], dict | None]:
    """(up to three drivers, cheapest first; the selected one or None). `own`: the person's own services, which they cannot book."""
    if chosen in own:
        raise HTTPException(403, "own_listing")
    every = [d.model_dump() for d in transport.drivers(start=start, end=end, passengers=guests, vehicle=None, city=None, limit=0, db=db)
             if d.id not in own]
    shown = every[:CHOICES]
    if chosen == NONE:
        return shown, None
    if not chosen:
        return shown, shown[0] if shown else None
    picked = next((d for d in every if d["id"] == chosen), None)
    if picked is None:
        raise HTTPException(404, "driver_not_found")
    if picked not in shown:
        shown = shown[:CHOICES - 1] + [picked]
    return shown, picked


def _split_of(price: float, times: int) -> dict:
    """(pay now, pay later) for one price booked `times` times, each booking rounded like the booking itself."""
    now, later = split(price)
    return {"pay_now": round(now * times, 2), "pay_later": round(later * times, 2)}


def plan(db: Session, clinic_id: str, procedure: str, start: date, guests: int = 1, airport: str = "", stay_id: str = "",
         arrival_driver: str = "", departure_driver: str = "", shuttle_driver: str = "", prefer: str = "near",
         user_id: int | None = None) -> dict:
    """The whole trip with its price. `prefer`: the stays nearest to the clinic, or the cheapest ("price"). `user_id`: who it
    is for, whose own listings are left out. Raises HTTPException with a short code."""
    clinic = db.get(MedicalClinic, clinic_id)
    if clinic is None or clinic.status != "live":
        raise HTTPException(404, "clinic_not_found")
    offer = next((p for p in clinic.procedures if p["key"] == procedure), None)
    if offer is None:
        raise HTTPException(400, "procedure_not_offered")
    if start < syria_today():
        raise HTTPException(400, "past_date")
    refuse_too_far(start)
    if guests > 30:
        raise HTTPException(400, "too_many_guests")
    if guests < 1:
        raise HTTPException(400, "invalid")

    visits = visit_dates(start, offer["visit_days"])
    end = max([start + timedelta(days=offer["nights"])] + [v + timedelta(days=1) for v in visits])
    refuse_too_far(end)  # the rides and visits up to the last day must be bookable too
    nights = (end - start).days
    schedule = []
    for i in range(nights + 1):
        day = start + timedelta(days=i)
        kind = "arrive" if i == 0 else "depart" if i == nights else "visit" if day in visits else "rest"
        schedule.append({"date": day, "kind": kind})

    missing = []
    stays = _stays(db, clinic, start, end, guests, stay_id, prefer, user_id)
    stay = None if stay_id == NONE else next((p for p in stays if p["id"] == stay_id), stays[0] if stays else None)
    if stay is None and stay_id != NONE:
        missing.append("stay")

    point = f"airport_{airport}" if airport else ""
    rides, picked = {}, {}
    own = own_services(db, user_id)
    for part, a, b, chosen in (("arrival", point, clinic.city, arrival_driver), ("departure", clinic.city, point, departure_driver),
                               ("shuttle", clinic.city, clinic.city, shuttle_driver)):
        if not (visits if part == "shuttle" else airport):  # no visit days, no clinic rides
            rides[part], picked[part] = [], None
            continue
        rides[part], picked[part] = _rides(db, a, b, guests, chosen, own)
        if picked[part] is None and chosen != NONE:
            missing.append(part)

    # Each amount with how many times it is booked, so that 10% is rounded per booking, like the bookings themselves.
    bookings = [(stay["stay_total"], 1)] if stay else []
    # The same split part by part, for the full details: the treatment is all paid at the clinic.
    splits = {"clinic": {"pay_now": 0, "pay_later": offer["price"]},
              "stay": _split_of(stay["stay_total"] if stay else 0, 1)}
    cost = {"treatment": offer["price"], "stay": stay["stay_total"] if stay else 0}
    for part in ("arrival", "departure", "shuttle"):
        times = 2 * len(visits) if part == "shuttle" else 1
        price = picked[part]["ride_price"] if picked[part] else 0
        cost[part] = price * times
        splits[part] = _split_of(price, times)
        if price:
            bookings.append((price, times))
    cost["total"] = round(sum(cost.values()), 2)
    cost["pay_now"] = round(sum(split(price)[0] * times for price, times in bookings), 2)
    cost["pay_later"] = round(cost["total"] - cost["pay_now"], 2)

    return {
        "clinic": _clinic_out(clinic),
        "procedure": {**offer, "name": PROCEDURES[procedure]},
        "start": start, "end": end, "nights": nights, "guests": guests, "airport": airport,
        "schedule": schedule, "stays": stays,
        "arrival_rides": rides["arrival"], "departure_rides": rides["departure"], "shuttle_rides": rides["shuttle"],
        "selected": {"stay_id": stay["id"] if stay else None,
                     **{f"{part}_driver": d["id"] if d else None for part, d in picked.items()}},
        "cost": cost, "splits": splits, "missing": missing,
    }


Airport = Literal["", "damascus", "aleppo", "latakia"]


@guest_router.get("/procedures")
def procedures(db: Session = Depends(get_db)):
    return procedures_catalogue(db)


@guest_router.get("/clinics")
def clinics(procedure: str | None = None, city: str | None = None, db: Session = Depends(get_db)):
    return clinics_for(db, procedure, city)


@guest_router.get("/plan")
def get_plan(clinic_id: str, procedure: str, start: date, guests: int = 1, airport: Airport = "", stay_id: str = "",
             arrival_driver: str = "", departure_driver: str = "", shuttle_driver: str = "", prefer: Literal["near", "price"] = "near",
             db: Session = Depends(get_db), user: User | None = Depends(optional_user)):
    require("medical_plan", per_ip=600)  # open to everyone; the assistant and request_trip call plan() without it
    return plan(db, clinic_id, procedure, start, guests, airport, stay_id, arrival_driver, departure_driver, shuttle_driver, prefer,
                user.id if user else None)


# Requests


class TripRequest(BaseModel):
    clinic_id: str = Field(max_length=80)
    procedure: str = Field(max_length=40)
    start: date
    guests: int = Field(1, ge=1, le=30)
    airport: Airport = ""
    stay_id: str | None = Field("", max_length=80)  # null: skip, like "none"
    arrival_driver: str | None = Field("", max_length=80)
    departure_driver: str | None = Field("", max_length=80)
    shuttle_driver: str | None = Field("", max_length=80)
    phone: str = Field(max_length=32)
    asked: list[Mention] = Field(default_factory=list, max_length=len(MENTIONS))  # what they mentioned, for the dentist


def _trip_out(db: Session, trip: MedicalTrip) -> dict:
    clinic = db.get(MedicalClinic, trip.clinic_id)
    return {
        "reference": trip.reference, "status": trip.status, "clinic_id": trip.clinic_id,
        "clinic_name": trip.package.get("clinic_name") or (clinic.name if clinic else {}),
        "city": trip.package.get("city") or (clinic.city if clinic else None),
        "procedure": trip.procedure, "procedure_name": PROCEDURES.get(trip.procedure, {}),
        "start": trip.start_date, "end": trip.end_date, "guests": trip.guests, "phone": trip.phone,
        "package": trip.package, "total": trip.total, "created_at": trip.created_at.replace(tzinfo=timezone.utc),
    }


@guest_router.post("/trips", status_code=201)
def request_trip(body: TripRequest, db: Session = Depends(get_db), user: User = Depends(require_user)):
    """Save a request for a whole trip. The server works out every price again; nothing is booked or charged."""
    require("medical_trip", user, per_user=10, per_ip=30, seconds=86400)
    phone = body.phone.strip()
    digits = phone.removeprefix("+").replace(" ", "").replace("-", "").translate(_DIGITS)
    if not (digits.isascii() and digits.isdigit() and 6 <= len(digits) <= 15) or international_digits(phone) is None:
        raise HTTPException(400, "bad_phone")
    chosen = {key: NONE if getattr(body, key) is None else getattr(body, key)
              for key in ("stay_id", "arrival_driver", "departure_driver", "shuttle_driver")}
    result = plan(db, body.clinic_id, body.procedure, body.start, body.guests, body.airport, user_id=user.id, **chosen)
    stay = next((p for p in result["stays"] if p["id"] == result["selected"]["stay_id"]), None)
    package = {
        "city": result["clinic"]["city"], "clinic_name": result["clinic"]["name"],  # as priced, whatever is edited later
        "airport": body.airport, "selected": result["selected"], "stay_name": stay["name"] if stay else None,
        "cost": result["cost"], "schedule": [{"date": r["date"].isoformat(), "kind": r["kind"]} for r in result["schedule"]],
    }
    if body.asked:
        package["asked"] = sorted(set(body.asked))
    with accept_lock:  # the check and the save together: identical requests at once make one trip
        db.refresh(user)
        if user.email.endswith("@deleted.invalid"):  # the account was deleted while we were pricing: keep nothing of theirs
            raise HTTPException(401, "sign_in")
        same = db.scalars(select(MedicalTrip).where(
            MedicalTrip.user_id == user.id, MedicalTrip.status == "requested", MedicalTrip.clinic_id == body.clinic_id,
            MedicalTrip.procedure == body.procedure, MedicalTrip.start_date == body.start, MedicalTrip.guests == result["guests"]))
        for first in same:  # the same request sent again (a lost answer) keeps the first
            if first.package == package and international_digits(first.phone) == international_digits(phone):
                return _trip_out(db, first)
        waiting = db.scalar(select(func.count()).where(MedicalTrip.user_id == user.id, MedicalTrip.status == "requested",
                                                       MedicalTrip.start_date >= syria_today()))
        if waiting >= MAX_WAITING:  # the admin answers each one by hand
            raise HTTPException(429, "too_many_requests")
        trip = MedicalTrip(reference=f"MED-{secrets.token_hex(6).upper()}", user_id=user.id, clinic_id=body.clinic_id,
                           procedure=body.procedure, start_date=body.start, end_date=result["end"], guests=result["guests"],
                           phone=phone, package=package, total=result["cost"]["total"])
        db.add(trip)
        db.commit()
    return _trip_out(db, trip)


def _find(db: Session, reference: str) -> MedicalTrip:
    trip = db.get(MedicalTrip, reference)
    if trip is None:
        raise HTTPException(404, "request_not_found")
    return trip


def _move(db: Session, trip: MedicalTrip, allowed: tuple[str, ...], status: str) -> dict:
    """Change the status only if it is still one of `allowed`: a guest's cancel and an admin's answer must not overwrite each other."""
    changed = db.execute(update(MedicalTrip).where(MedicalTrip.reference == trip.reference, MedicalTrip.status.in_(allowed))
                         .values(status=status)).rowcount
    db.commit()
    if not changed:
        raise HTTPException(409, "not_pending")
    db.refresh(trip)
    return _trip_out(db, trip)


@guest_router.get("/trips")
def my_trips(db: Session = Depends(get_db), user: User = Depends(require_user)):
    query = select(MedicalTrip).where(MedicalTrip.user_id == user.id).order_by(MedicalTrip.created_at.desc())
    return [_trip_out(db, t) for t in db.scalars(query.limit(MAX_ROWS))]


@guest_router.post("/trips/{reference}/cancel")
def cancel_trip(reference: str, db: Session = Depends(get_db), user: User = Depends(require_user)):
    trip = _find(db, reference)
    if trip.user_id != user.id:
        raise HTTPException(404, "request_not_found")  # never tell a stranger that the trip exists
    if trip.status not in ("requested", "confirmed"):
        raise HTTPException(409, "not_pending")
    if trip.start_date < syria_today():
        raise HTTPException(409, "too_late")
    return _move(db, trip, ("requested", "confirmed"), "cancelled")


# Admin


@admin_router.get("/trips")
def admin_trips(db: Session = Depends(get_db)):
    out = []
    for trip in db.scalars(select(MedicalTrip)
                           .order_by(MedicalTrip.status != "requested", MedicalTrip.created_at.desc()).limit(MAX_ROWS)):  # waiting ones first
        guest = db.get(User, trip.user_id)
        out.append({**_trip_out(db, trip), "guest_name": guest.name if guest else None, "guest_email": guest.email if guest else None})
    return out


class Decision(BaseModel):
    status: Literal["confirmed", "declined"]


@admin_router.post("/trips/{reference}")
def decide(reference: str, body: Decision, db: Session = Depends(get_db)):
    trip = _find(db, reference)
    if trip.status != "requested":
        raise HTTPException(409, "not_pending")
    if body.status == "confirmed":
        if trip.start_date < syria_today():
            raise HTTPException(409, "past_date")
        clinic = db.get(MedicalClinic, trip.clinic_id)
        if clinic is None or clinic.status != "live":
            raise HTTPException(409, "clinic_not_found")
    return _move(db, trip, ("requested",), body.status)


class Offer(BaseModel):
    key: ProcedureKey
    price: int = Field(ge=1, le=100_000)
    nights: int = Field(ge=1, le=60)
    visit_days: list[int] = Field(max_length=30)
    # Only what the clinic says: how many months later a second visit is usually needed. Left out when it says nothing.
    second_visit_months: int | None = Field(None, ge=1, le=24)

    @model_serializer(mode="wrap")
    def _only_what_is_said(self, handler):
        return {k: v for k, v in handler(self).items() if v is not None}

    @model_validator(mode="after")
    def _inside_the_stay(self):
        self.visit_days = sorted(set(self.visit_days))
        if any(d < 1 or d >= self.nights for d in self.visit_days):
            raise ValueError("visit days are between arrival and departure")
        return self


class ClinicIn(BaseModel):
    name: _texts(80)
    city: City
    area: _texts(80) = {}
    about: _texts(2000) = {}
    status: Literal["live", "hidden"] = "live"
    procedures: list[Offer] = Field(min_length=1, max_length=len(PROCEDURES))

    _clean = field_validator("name", "area", "about")(_drop_empty)

    @model_validator(mode="after")
    def _complete(self):
        if not self.name:
            raise ValueError("a name is needed")
        if len({p.key for p in self.procedures}) != len(self.procedures):
            raise ValueError("each procedure once")
        return self


def _admin_clinic(row: MedicalClinic) -> dict:
    return {**_clinic_out(row), "status": row.status}


@admin_router.get("/clinics")
def admin_clinics(db: Session = Depends(get_db)):
    return [_admin_clinic(c) for c in db.scalars(select(MedicalClinic).order_by(MedicalClinic.id).limit(MAX_ROWS))]


@admin_router.post("/clinics", status_code=201)
def add_clinic(body: ClinicIn, db: Session = Depends(get_db)):
    row = MedicalClinic(id=f"clinic-{secrets.token_hex(5)}", **body.model_dump())
    db.add(row)
    db.commit()
    return _admin_clinic(row)


@admin_router.put("/clinics/{clinic_id}")
def edit_clinic(clinic_id: str, body: ClinicIn, db: Session = Depends(get_db)):
    row = db.get(MedicalClinic, clinic_id)
    if row is None:
        raise HTTPException(404, "clinic_not_found")
    for key, value in body.model_dump().items():
        setattr(row, key, value)
    db.commit()
    return _admin_clinic(row)


router = APIRouter()  # app/features loads the one called `router`
router.include_router(guest_router)
router.include_router(admin_router)
