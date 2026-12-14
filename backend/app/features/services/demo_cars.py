"""About 30 example cars from 4 example providers, for trying car rental.

    python -m app.load_demo_cars            # add the example cars, skipping ids already there
    python -m app.load_demo_cars --remove   # delete example cars that have no bookings

A new database gets them by itself (see __init__.py). Makes and models are plain text:
cars common in Syria, no logos or photos. Prices are US dollars per day.
"""

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from ...locations import approx_location
from .models import ServiceBooking, ServiceListing

PREFIX = "car-ex-"


def _t(en, ar, fr, de):
    return {"en": en, "ar": ar, "fr": fr, "de": de}


# make, model, Arabic name, category, seats, gearbox, fuel
MODELS = {
    "rio": ("Kia", "Rio", "كيا ريو", "small", 5, "manual", "petrol"),
    "accent": ("Hyundai", "Accent", "هيونداي أكسنت", "small", 5, "automatic", "petrol"),
    "picanto": ("Kia", "Picanto", "كيا بيكانتو", "small", 4, "manual", "petrol"),
    "i10": ("Hyundai", "i10", "هيونداي i10", "small", 4, "automatic", "petrol"),
    "corolla": ("Toyota", "Corolla", "تويوتا كورولا", "family", 5, "automatic", "petrol"),
    "elantra": ("Hyundai", "Elantra", "هيونداي إلنترا", "family", 5, "automatic", "petrol"),
    "cerato": ("Kia", "Cerato", "كيا سيراتو", "family", 5, "manual", "petrol"),
    "corolla_h": ("Toyota", "Corolla Hybrid", "تويوتا كورولا هايبرد", "family", 5, "automatic", "hybrid"),
    "sportage": ("Kia", "Sportage", "كيا سبورتاج", "suv", 5, "automatic", "petrol"),
    "tucson": ("Hyundai", "Tucson", "هيونداي توسان", "suv", 5, "automatic", "diesel"),
    "santafe": ("Hyundai", "Santa Fe", "هيونداي سانتا في", "suv", 7, "automatic", "diesel"),
    "landcruiser": ("Toyota", "Land Cruiser", "تويوتا لاند كروزر", "suv", 7, "automatic", "diesel"),
    "h1": ("Hyundai", "H1", "هيونداي H1", "van", 9, "manual", "diesel"),
    "hiace": ("Toyota", "Hiace", "تويوتا هايس", "van", 12, "manual", "diesel"),
    "carnival": ("Kia", "Carnival", "كيا كرنفال", "van", 8, "automatic", "diesel"),
    "eclass": ("Mercedes-Benz", "E-Class", "مرسيدس E", "luxury", 5, "automatic", "petrol"),
}

ABOUT = {
    "small": _t("Small and easy to park, light on fuel. Good for the city.", "صغيرة وسهلة الركن وتصرف قليل. مناسبة للمدينة.",
                "Petite, facile à garer et économe. Idéale en ville.", "Klein, leicht zu parken und sparsam. Gut für die Stadt."),
    "family": _t("A comfortable saloon with room for a family and its bags.", "سيارة مريحة تتسع لعائلة وحقائبها.",
                 "Une berline confortable, avec de la place pour une famille et ses bagages.", "Eine bequeme Limousine mit Platz für Familie und Gepäck."),
    "suv": _t("High and strong, for mountain roads and long trips.", "عالية وقوية، للطرق الجبلية والرحلات الطويلة.",
              "Haute et solide, pour les routes de montagne et les longs trajets.", "Hoch und kräftig, für Bergstraßen und lange Fahrten."),
    "van": _t("Seats for a big family or a group, with space for luggage.", "مقاعد لعائلة كبيرة أو مجموعة، مع مكان للأمتعة.",
              "Des places pour une grande famille ou un groupe, avec de l'espace pour les bagages.", "Sitze für eine große Familie oder Gruppe, mit Platz für Gepäck."),
    "luxury": _t("A quiet, comfortable car for weddings and business trips.", "سيارة هادئة ومريحة للأعراس ورحلات العمل.",
                 "Une voiture calme et confortable pour les mariages et les voyages d'affaires.", "Ein ruhiges, bequemes Auto für Hochzeiten und Geschäftsreisen."),
}

# Each provider: name, deposit for small cars, and its areas per city.
PROVIDERS = {
    "sham": ("Sham Drive", {
        "damascus": _t("Mezzeh, Damascus", "المزة، دمشق", "Mezzé, Damas", "Mezzeh, Damaskus"),
        "homs": _t("Old City, Homs", "حمص القديمة", "Vieille ville, Homs", "Altstadt, Homs"),
    }),
    "halab": ("Halab Cars", {
        "aleppo": _t("Aziziyeh, Aleppo", "العزيزية، حلب", "Aziziyé, Alep", "Azizieh, Aleppo"),
    }),
    "sahel": ("Sahel Rent a Car", {
        "latakia": _t("Corniche, Latakia", "الكورنيش، اللاذقية", "Corniche, Lattaquié", "Corniche, Latakia"),
        "tartus": _t("Corniche, Tartus", "الكورنيش، طرطوس", "Corniche, Tartous", "Corniche, Tartus"),
    }),
    "qasioun": ("Qasioun Auto", {
        "damascus": _t("Abu Rummaneh, Damascus", "أبو رمانة، دمشق", "Abou Roummané, Damas", "Abu Rummaneh, Damaskus"),
        "homs": _t("Al-Hamra, Homs", "الحمراء، حمص", "Al-Hamra, Homs", "Al-Hamra, Homs"),
    }),
}

# provider, city, model, year, price, driver per day (None: no driver), driver languages, airport fees, stay fee, deposit
CARS = [
    ("sham", "damascus", "rio", 2017, 27, 15, "ar", {"damascus": 12}, 5, 150),
    ("sham", "damascus", "accent", 2019, 32, 18, "ar en", {"damascus": 12}, 5, 150),
    ("sham", "damascus", "corolla", 2020, 45, 20, "ar en", {"damascus": 12}, 5, 250),
    ("sham", "damascus", "sportage", 2021, 65, 20, "ar en fr", {"damascus": 15}, 8, 400),
    ("sham", "damascus", "h1", 2018, 75, 22, "ar en", {"damascus": 15}, 10, 400),
    ("qasioun", "damascus", "picanto", 2016, 25, None, "", {}, 5, 100),
    ("qasioun", "damascus", "elantra", 2019, 42, 18, "ar de", {"damascus": 10}, 5, 250),
    ("qasioun", "damascus", "landcruiser", 2015, 80, 25, "ar en ru", {"damascus": 15}, 10, 600),
    ("qasioun", "damascus", "eclass", 2018, 120, 25, "ar en fr", {"damascus": 15}, 10, 800),
    ("halab", "aleppo", "rio", 2018, 26, 15, "ar", {"aleppo": 10}, 5, 150),
    ("halab", "aleppo", "accent", 2017, 28, 15, "ar tr", {"aleppo": 10}, 5, 150),
    ("halab", "aleppo", "cerato", 2019, 38, 18, "ar en", {"aleppo": 10}, 5, 200),
    ("halab", "aleppo", "corolla", 2021, 48, 20, "ar en", {"aleppo": 12}, 5, 250),
    ("halab", "aleppo", "tucson", 2020, 62, 20, "ar en tr", {"aleppo": 12}, 8, 400),
    ("halab", "aleppo", "carnival", 2019, 85, 22, "ar en", {"aleppo": 15}, 10, 500),
    ("halab", "aleppo", "i10", 2020, 30, None, "", {}, None, 100),
    ("sahel", "latakia", "picanto", 2019, 28, 15, "ar", {"latakia": 10}, 5, 100),
    ("sahel", "latakia", "accent", 2020, 33, 18, "ar en", {"latakia": 10}, 5, 150),
    ("sahel", "latakia", "corolla_h", 2022, 50, 20, "ar en fr", {"latakia": 10}, 5, 300),
    ("sahel", "latakia", "santafe", 2019, 70, 22, "ar en", {"latakia": 12}, 8, 450),
    ("sahel", "latakia", "hiace", 2017, 90, 25, "ar", {"latakia": 15}, 10, 500),
    ("sahel", "latakia", "rio", 2016, 25, None, "", {}, 5, 100),
    ("sahel", "tartus", "rio", 2018, 27, 15, "ar", {"latakia": 18}, 5, 150),
    ("sahel", "tartus", "elantra", 2018, 40, 18, "ar en", {"latakia": 18}, 5, 200),
    ("sahel", "tartus", "sportage", 2019, 58, 20, "ar en de", {"latakia": 20}, 8, 400),
    ("sahel", "tartus", "h1", 2016, 65, 20, "ar", {"latakia": 20}, 10, 400),
    ("qasioun", "homs", "accent", 2018, 29, 15, "ar", {"damascus": 20}, 5, 150),
    ("qasioun", "homs", "cerato", 2020, 39, 18, "ar en", {"damascus": 20}, 5, 200),
    ("sham", "homs", "tucson", 2018, 55, 18, "ar en", {}, 8, 350),
    ("sham", "homs", "h1", 2019, 70, 20, "ar", {"damascus": 20}, 10, 400),
]


def make_demo_cars() -> list[dict]:
    """The example cars as table rows; the same every time."""
    rows = []
    for i, (provider, city, key, year, price, driver, langs, airports, stay_fee, deposit) in enumerate(CARS):
        make, model, arabic, category, seats, gearbox, fuel = MODELS[key]
        name, areas = PROVIDERS[provider]
        car_id = f"{PREFIX}{i + 1:03d}"
        lat, lng = approx_location(car_id, city, areas[city])
        rows.append({
            "id": car_id, "service": "car_rental", "position": i, "owner_id": None, "provider_name": name,
            "title": _t(f"{make} {model}", arabic, f"{make} {model}", f"{make} {model}"),
            "about": ABOUT[category], "area": areas[city], "city": city, "price": price, "photos": [],
            "status": "live", "lat": lat, "lng": lng,
            "attributes": {
                "make": make, "model": model, "category": category, "seats": seats, "gearbox": gearbox,
                "fuel": fuel, "ac": True, "year": year, "driver_price": driver,
                "driver_languages": langs.split() if driver else [], "deposit": deposit,
                "airport_fees": airports, "stay_fee": stay_fee,
            },
        })
    return rows


def add_demo_cars(db: Session) -> int:
    """Insert the example cars that are not there yet. Returns how many."""
    existing = set(db.scalars(select(ServiceListing.id).where(ServiceListing.id.like(f"{PREFIX}%"))))
    start = (db.scalar(select(func.max(ServiceListing.position))) or 0) + 1
    added = 0
    for row in make_demo_cars():
        if row["id"] not in existing:
            db.add(ServiceListing(**{**row, "position": start + row["position"]}))
            added += 1
    db.commit()
    return added


def remove_demo_cars(db: Session) -> tuple[int, int]:
    """Delete example cars without bookings. Returns (removed, kept because booked)."""
    booked = set(db.scalars(select(ServiceBooking.listing_id).where(ServiceBooking.listing_id.like(f"{PREFIX}%"))))
    removed = kept = 0
    for car in db.scalars(select(ServiceListing).where(ServiceListing.id.like(f"{PREFIX}%"))).all():
        if car.id in booked:
            kept += 1
        else:
            db.delete(car)
            removed += 1
    db.commit()
    return removed, kept
