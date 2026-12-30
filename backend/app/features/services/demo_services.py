"""Example drivers (transport) and tourist guides, for trying those services.

    python -m app.load_demo_services            # add example cars, drivers and guides, skipping ids already there
    python -m app.load_demo_services --remove   # delete the examples that have no bookings

A new database gets them by itself (see __init__.py). Names are made up. Prices are
US dollars: per ride for drivers, per group for guides (full day / half day).
"""

import math

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from ...locations import CITY_CENTRES, approx_location
from .demo_cars import PREFIX as CAR_PREFIX
from .demo_cars import make_demo_cars
from .models import ServiceBooking, ServiceListing

DRIVER_PREFIX = "ride-ex-"
GUIDE_PREFIX = "guide-ex-"
EVENT_PREFIX = "event-ex-"
PREFIXES = (CAR_PREFIX, DRIVER_PREFIX, GUIDE_PREFIX, EVENT_PREFIX)


def _t(en, ar, fr, de):
    return {"en": en, "ar": ar, "fr": fr, "de": de}


AREAS = {
    "damascus": _t("Damascus", "دمشق", "Damas", "Damaskus"),
    "aleppo": _t("Aleppo", "حلب", "Alep", "Aleppo"),
    "homs": _t("Homs", "حمص", "Homs", "Homs"),
    "hama": _t("Hama", "حماة", "Hama", "Hama"),
    "latakia": _t("Latakia", "اللاذقية", "Lattaquié", "Latakia"),
    "tartus": _t("Tartus", "طرطوس", "Tartous", "Tartus"),
    "palmyra": _t("Palmyra", "تدمر", "Palmyre", "Palmyra"),
}

VEHICLES = {
    "sedan": _t("Air-conditioned saloon, room for 4 and their bags.", "سيارة مكيفة تتسع لأربعة أشخاص وحقائبهم.",
                "Berline climatisée, pour 4 personnes et leurs bagages.", "Klimatisierte Limousine für 4 Personen und Gepäck."),
    "suv": _t("A strong car for mountain roads and long trips.", "سيارة قوية للطرق الجبلية والمشاوير الطويلة.",
              "Une voiture solide pour les routes de montagne et les longs trajets.", "Ein kräftiges Auto für Bergstraßen und lange Fahrten."),
    "van": _t("A van for a family or a small group, with space for luggage.", "فان لعائلة أو مجموعة صغيرة، مع مكان للأمتعة.",
              "Un van pour une famille ou un petit groupe, avec de la place pour les bagages.", "Ein Van für eine Familie oder kleine Gruppe, mit Platz für Gepäck."),
    "minibus": _t("A minibus for groups, weddings and tours.", "ميكروباص للمجموعات والأعراس والجولات.",
                  "Un minibus pour les groupes, les mariages et les visites.", "Ein Kleinbus für Gruppen, Hochzeiten und Ausflüge."),
}

# driver name, Arabic name, company, city, vehicle, make and model, seats, languages, airports, other cities, in the city
DRIVERS = [
    ("Abu Fadi", "أبو فادي", "Sham Drive", "damascus", "sedan", "Hyundai Elantra", 4, "ar en", {"damascus": 25}, {"homs": 60, "hama": 75}, 6),
    ("Samer", "سامر", "Sham Drive", "damascus", "van", "Hyundai H1", 8, "ar en fr", {"damascus": 35}, {"homs": 80, "hama": 95, "latakia": 140}, 10),
    ("Rami", "رامي", "Qasioun Auto", "damascus", "suv", "Kia Sportage", 4, "ar en de", {"damascus": 30}, {"palmyra": 150, "homs": 70}, 8),
    ("Abu Ali", "أبو علي", "Qasioun Auto", "damascus", "minibus", "Toyota Coaster", 22, "ar", {"damascus": 60}, {"homs": 150, "aleppo": 280}, 25),
    ("Khaled", "خالد", "Halab Cars", "aleppo", "sedan", "Kia Cerato", 4, "ar tr", {"aleppo": 18}, {"hama": 55}, 5),
    ("Bassel", "باسل", "Halab Cars", "aleppo", "van", "Kia Carnival", 7, "ar en", {"aleppo": 25}, {"hama": 75, "latakia": 120}, 8),
    ("Nour", "نور", "Sahel Rent a Car", "latakia", "sedan", "Toyota Corolla", 4, "ar en fr", {"latakia": 15}, {"tartus": 35, "damascus": 130}, 5),
    ("Fares", "فارس", "Sahel Rent a Car", "latakia", "van", "Toyota Hiace", 11, "ar en", {"latakia": 22}, {"tartus": 50, "homs": 90}, 8),
    ("Elias", "إلياس", "Sahel Rent a Car", "tartus", "sedan", "Hyundai Accent", 4, "ar en", {"latakia": 30}, {"homs": 45}, 4),
    ("Majd", "مجد", "Orontes Rides", "hama", "sedan", "Kia Rio", 4, "ar en", {"damascus": 90, "aleppo": 60}, {"homs": 25}, 4),
    ("Hadi", "هادي", "Orontes Rides", "homs", "suv", "Hyundai Tucson", 4, "ar en", {"damascus": 70}, {"palmyra": 90, "tartus": 45}, 5),
    ("Zaid", "زيد", "Desert Line", "palmyra", "suv", "Toyota Land Cruiser", 6, "ar en", {}, {"homs": 85}, 10),
]

SPECIALTY_TEXT = {
    "old_cities": _t("old cities", "المدن القديمة", "les vieilles villes", "Altstädte"),
    "castles": _t("castles", "القلاع", "les châteaux", "Burgen"),
    "ruins": _t("ancient ruins", "الآثار القديمة", "les ruines antiques", "antike Ruinen"),
    "museums": _t("museums", "المتاحف", "les musées", "Museen"),
    "food": _t("food and markets", "الأكل والأسواق", "la cuisine et les marchés", "Essen und Märkte"),
    "nature": _t("nature walks", "الطبيعة", "les balades nature", "Naturwanderungen"),
    "faith": _t("mosques and churches", "الجوامع والكنائس", "mosquées et églises", "Moscheen und Kirchen"),
}

# name, Arabic name, city, other cities, languages, specialties, full day, half day, max group, licensed, years
GUIDES = [
    ("Lina Haddad", "لينا حداد", "damascus", [], "ar en fr", "old_cities faith food", 70, 40, 15, True, 12),
    ("Omar Khatib", "عمر الخطيب", "damascus", ["palmyra"], "ar en de", "old_cities museums ruins", 80, 45, 20, True, 18),
    ("Rania Saleh", "رانيا صالح", "damascus", [], "ar en", "food old_cities", 55, 30, 10, False, 4),
    ("Yusuf Ali", "يوسف علي", "aleppo", [], "ar en tr", "old_cities castles food", 65, 35, 15, True, 9),
    ("Maya Nasser", "مايا ناصر", "aleppo", ["hama"], "ar fr", "castles museums", 60, 35, 12, True, 7),
    ("George Shamoun", "جورج شمعون", "homs", ["tartus"], "ar en", "castles faith nature", 75, 40, 15, True, 15),
    ("Hiba Darwish", "هبة درويش", "hama", [], "ar en", "old_cities nature", 50, 30, 12, False, 5),
    ("Karim Youssef", "كريم يوسف", "latakia", ["tartus"], "ar en ru", "castles nature ruins", 65, 35, 15, True, 10),
    ("Sara Mansour", "سارة منصور", "tartus", ["latakia"], "ar en fr", "nature food", 55, 30, 12, False, 6),
    ("Adnan Hamwi", "عدنان حموي", "palmyra", ["homs"], "ar en", "ruins museums", 90, 55, 20, True, 25),
]


# Where the airports are, for ride prices.
AIRPORT_SPOTS = {"damascus": (33.411, 36.516), "aleppo": (36.181, 37.224), "latakia": (35.401, 35.949)}
# Per vehicle: a starting price and a price per km on the road, in US dollars.
RATES = {"sedan": (8, 0.30), "suv": (12, 0.38), "van": (15, 0.45), "minibus": (30, 0.90)}


def road_km(a: tuple[float, float], b: tuple[float, float]) -> float:
    """Roughly the road distance: the straight line plus a quarter for the roads' bends."""
    lat1, lng1, lat2, lng2 = map(math.radians, (*a, *b))
    h = math.sin((lat2 - lat1) / 2) ** 2 + math.cos(lat1) * math.cos(lat2) * math.sin((lng2 - lng1) / 2) ** 2
    return 6371 * 2 * math.asin(math.sqrt(h)) * 1.25


def ride_price(vehicle: str, km: float) -> int:
    base, per_km = RATES[vehicle]
    return max(5, int(round((base + km * per_km) / 5) * 5))


def _routes(city: str, vehicle: str) -> tuple[dict, dict]:
    """Every example driver drives to every airport and every other city, priced by distance."""
    home = CITY_CENTRES[city]
    airports = {a: ride_price(vehicle, road_km(home, spot)) for a, spot in AIRPORT_SPOTS.items()}
    cities = {c: ride_price(vehicle, road_km(home, spot)) for c, spot in CITY_CENTRES.items() if c != city}
    return airports, cities


def _driver_rows() -> list[dict]:
    rows = []
    for i, (name, arabic, company, city, vehicle, model, seats, langs, airports, cities, in_city) in enumerate(DRIVERS):
        driver_id = f"{DRIVER_PREFIX}{i + 1:03d}"
        airports, cities = _routes(city, vehicle)  # the table's own routes are only a reminder of the usual ones
        lat, lng = approx_location(driver_id, city, AREAS[city])
        rows.append({
            "id": driver_id, "service": "transport", "position": 100 + i, "owner_id": None, "provider_name": company,
            "title": _t(f"{name}, {model}", f"{arabic}، {model}", f"{name}, {model}", f"{name}, {model}"),
            "about": VEHICLES[vehicle], "area": AREAS[city], "city": city, "price": None, "photos": [], "status": "live",
            "lat": lat, "lng": lng,
            "attributes": {"vehicle": vehicle, "make_model": model, "seats": seats, "languages": langs.split(),
                           "airport_prices": airports, "city_prices": cities, "in_city_price": in_city},
        })
    return rows


def _guide_about(specialties: list[str], years: int) -> dict:
    out = {}
    for lang, (lead, years_text) in {
        "en": ("Tours of", f"{years} years guiding."), "ar": ("جولات في", f"{years} سنة خبرة بالإرشاد."),
        "fr": ("Visites :", f"{years} ans d'expérience."), "de": ("Führungen:", f"{years} Jahre Erfahrung."),
    }.items():
        out[lang] = f"{lead} {', '.join(SPECIALTY_TEXT[s][lang] for s in specialties)}. {years_text}"
    return out


def _guide_rows() -> list[dict]:
    rows = []
    for i, (name, arabic, city, others, langs, specialties, full, half, group, licensed, years) in enumerate(GUIDES):
        guide_id = f"{GUIDE_PREFIX}{i + 1:03d}"
        lat, lng = approx_location(guide_id, city, AREAS[city])
        rows.append({
            "id": guide_id, "service": "guides", "position": 200 + i, "owner_id": None, "provider_name": name,
            "title": _t(name, arabic, name, name), "about": _guide_about(specialties.split(), years), "area": AREAS[city],
            "city": city, "price": full, "photos": [], "status": "live", "lat": lat, "lng": lng,
            "attributes": {"languages": langs.split(), "specialties": specialties.split(), "cities": others,
                           "half_day_price": half, "max_group": group, "licensed": licensed, "years": years},
        })
    return rows


# Made-up events. Most repeat every week, so the examples never run out of dates.
# title (en, ar), city, venue (en, ar), category, weekdays (0 Monday), time, hours, tickets, seats, family, about (en, ar)
EVENTS = [
    (("Jasmine Nights", "ليالي الياسمين"), "damascus", ("A courtyard house, Old City", "بيت عربي، دمشق القديمة"), "music", [3, 4], "20:00", 3,
     {"standard": 12, "vip": 25, "child": 6}, 120, True,
     ("Oud, qanun and old songs under the lemon trees of a courtyard house.", "عود وقانون وطرب قديم تحت شجر الليمون ببيت عربي.")),
    (("The Storyteller's Evening", "سهرة الحكواتي"), "damascus", ("A café near the Umayyad Mosque", "قهوة جنب الجامع الأموي"), "heritage", [0, 2], "19:30", 2,
     {"standard": 5, "child": 2}, 40, True,
     ("A hakawati tells the old tales of Antar and Baybars, with tea and coffee.", "حكواتي بيحكي سيرة عنترة والظاهر بيبرس، مع شاي وقهوة.")),
    (("Puppet Theatre for Children", "مسرح الدمى للأطفال"), "damascus", ("A cultural centre, Mezzeh", "مركز ثقافي، المزة"), "family", [5, 6], "11:00", 1,
     {"standard": 4, "child": 3}, 80, True,
     ("A puppet show in Arabic for children from four to ten.", "عرض دمى بالعربي للأطفال من أربع لعشر سنين.")),
    (("Gallery Night", "سهرة المعارض"), "damascus", ("A gallery, Abu Rummaneh", "صالة عرض، أبو رمانة"), "art", [1], "18:00", 3,
     {"standard": 0}, 150, True,
     ("New paintings and photographs by young Syrian artists. Free, but book a place.", "لوحات وصور جديدة لفنانين سوريين شباب. الدخول مجاني بس احجز مكانك.")),
    (("Citadel Lights", "أضواء القلعة"), "aleppo", ("Below the Citadel", "تحت القلعة"), "heritage", [4, 5], "20:00", 1,
     {"standard": 8, "vip": 15, "child": 4}, 300, True,
     ("A sound and light show telling the Citadel's story on its own walls.", "عرض صوت وضوء بيحكي قصة القلعة على أسوارها.")),
    (("Aleppo Kitchen Fair", "معرض المطبخ الحلبي"), "aleppo", ("A park, Aziziyeh", "حديقة، العزيزية"), "food", [5], "12:00", 5,
     {"standard": 3, "child": 1}, 500, True,
     ("Kibbeh, kebab with cherries and sweets from Aleppo's best kitchens.", "كبة وكباب بالكرز وحلويات من أطيب مطابخ حلب.")),
    (("Dabke Night", "سهرة دبكة"), "homs", ("A hall, Old City", "صالة، حمص القديمة"), "festival", [3], "20:00", 3,
     {"standard": 6, "child": 3}, 200, True,
     ("A folk band and dabke dancers. Everyone ends up in the line.", "فرقة شعبية ودبيكة. بالآخر الكل بيدبك.")),
    (("Norias Evening Market", "سوق النواعير المسائي"), "hama", ("By the norias", "جنب النواعير"), "food", [4], "17:00", 4,
     {"standard": 2, "child": 1}, 400, True,
     ("Street food, crafts and music by the turning water wheels.", "أكل شارع وأشغال يدوية وموسيقى جنب النواعير.")),
    (("Coast Summer Beats", "إيقاعات الساحل"), "latakia", ("A beach club, the Blue Beach", "نادي بحري، الشاطئ الأزرق"), "music", [5], "21:00", 4,
     {"standard": 15, "vip": 35}, 800, False,
     ("DJs and live bands by the sea until late. Adults only.", "دي جي وفرق حية عالبحر لآخر الليل. للكبار بس.")),
    (("Arwad Boat and Fish Night", "رحلة أرواد وعشاء السمك"), "tartus", ("Tartus harbour", "مرفأ طرطوس"), "food", [4], "18:00", 4,
     {"standard": 20, "child": 10}, 30, True,
     ("A boat to Arwad island at sunset, then a fish dinner by the water.", "مركب لجزيرة أرواد وقت الغروب، وبعدين عشاء سمك عالمي.")),
    (("Desert Star Night", "ليلة نجوم الصحراء"), "palmyra", ("A Bedouin tent outside the town", "خيمة بدوية برا البلد"), "festival", [5], "20:00", 4,
     {"standard": 18, "child": 9}, 60, True,
     ("Stars, a telescope, Bedouin coffee and music in the desert.", "نجوم وتلسكوب وقهوة مرة وموسيقى بالصحرا.")),
    (("Coast Fun Run", "سباق الساحل الشعبي"), "latakia", ("The Corniche", "الكورنيش"), "sport", [6], "08:00", 3,
     {"standard": 10, "child": 5}, 1000, True,
     ("A 5 km run along the sea, for everyone. A T-shirt and breakfast at the end.", "سباق 5 كم عالبحر للكل. تيشرت وفطور بالآخر.")),
]


def _event_rows() -> list[dict]:
    rows = []
    for i, ((en, ar), city, (venue_en, venue_ar), category, weekdays, time, hours, tickets, seats, family, (about_en, about_ar)) in enumerate(EVENTS):
        event_id = f"{EVENT_PREFIX}{i + 1:03d}"
        venue = _t(venue_en, venue_ar, venue_en, venue_en)
        lat, lng = approx_location(event_id, city, venue)
        rows.append({
            "id": event_id, "service": "events", "position": 300 + i, "owner_id": None, "provider_name": None,
            "title": _t(en, ar, en, en), "about": _t(about_en, about_ar, about_en, about_en), "area": venue, "city": city,
            "price": tickets["standard"], "photos": [], "status": "live", "lat": lat, "lng": lng,
            "attributes": {"category": category, "time": time, "hours": hours, "dates": [], "weekdays": weekdays,
                           "first_day": None, "last_day": None, "tickets": tickets, "capacity": seats, "family": family},
        })
    return rows

# (name, city, street or quarter, cuisine, opens, closes, seats, price per person, closed weekdays, family, about)
RESTAURANTS = [
    (("Old Courtyard Table", "مائدة الدار العتيقة"), "damascus", ("Old City", "الشام القديمة"), "syrian", "12:00", "23:30", 60, 15, [], True,
     ("Damascene dishes around a fountain.", "أكلات شامية حوالين البحرة.")),
    (("Qasioun View Grill", "مشاوي إطلالة قاسيون"), "damascus", ("Muhajireen", "المهاجرين"), "grill", "17:00", "23:30", 80, 18, [], True,
     ("Grills with the city lights below.", "مشاوي وأضواء المدينة تحتك.")),
    (("Citadel Kitchen", "مطبخ القلعة"), "aleppo", ("By the citadel", "جنب القلعة"), "syrian", "12:00", "23:00", 50, 14, [], True,
     ("Kebab with cherries and Aleppo mezze.", "كباب بالكرز ومازة حلبية.")),
    (("Baron Sweets House", "بيت حلويات البارون"), "aleppo", ("Al Aziziyah", "العزيزية"), "sweets", "10:00", "22:00", 30, 6, [], True,
     ("Pistachio sweets and coffee.", "حلويات بالفستق وقهوة.")),
    (("Orontes Waterwheel Cafe", "قهوة ناعورة العاصي"), "hama", ("By the waterwheels", "عند النواعير"), "cafe", "09:00", "23:00", 40, 7, [], True,
     ("Breakfast and tea by the river.", "فطور وشاي عالنهر.")),
    (("Homs Family Table", "سفرة العيلة الحمصية"), "homs", ("Al Waer", "الوعر"), "syrian", "12:00", "22:00", 45, 12, [4], True,
     ("Home cooking, closed on Fridays.", "طبخ بيت، مسكّر يوم الجمعة.")),
    (("Arwad Fish House", "بيت سمك أرواد"), "tartus", ("The Corniche", "الكورنيش"), "seafood", "12:00", "23:00", 70, 22, [], True,
     ("The morning's catch, facing the island.", "صيد اليوم، قبالة الجزيرة.")),
    (("Blue Coast Terrace", "تراس الساحل الأزرق"), "latakia", ("Southern Corniche", "الكورنيش الجنوبي"), "seafood", "13:00", "23:30", 90, 20, [], True,
     ("Seafood and mezze by the water.", "مأكولات بحرية ومازة عالمي.")),
    (("Lattakia Espresso Lab", "مختبر القهوة باللاذقية"), "latakia", ("The American Quarter", "الأمريكان"), "cafe", "08:00", "22:00", 25, 6, [], True,
     ("Good coffee and light lunches.", "قهوة طيبة وغدا خفيف.")),
    (("Palmyra Oasis Table", "مائدة واحة تدمر"), "palmyra", ("By the oasis", "عند الواحة"), "international", "11:00", "22:00", 35, 13, [], True,
     ("Under the palms, near the ruins.", "تحت النخيل، قريب من الآثار.")),
]


def _restaurant_rows() -> list[dict]:
    rows = []
    for i, ((en, ar), city, (area_en, area_ar), cuisine, opens, closes, seats, price, closed, family, (about_en, about_ar)) in enumerate(RESTAURANTS):
        row_id = f"restaurant-ex-{i + 1:03d}"
        area = _t(area_en, area_ar, area_en, area_en)
        lat, lng = approx_location(row_id, city, area)
        rows.append({
            "id": row_id, "service": "restaurants", "position": 400 + i, "owner_id": None, "provider_name": None,
            "title": _t(en, ar, en, en), "about": _t(about_en, about_ar, about_en, about_en), "area": area, "city": city,
            "price": price, "photos": [], "status": "live", "lat": lat, "lng": lng,
            "attributes": {"cuisine": cuisine, "opens": opens, "closes": closes, "seats": seats, "price_per_person": price,
                           "closed_days": closed, "family": family},
        })
    return rows


def make_demo_services() -> list[dict]:
    """Every example listing (cars, drivers, guides, events, restaurants) as table rows; the same every time."""
    return make_demo_cars() + _driver_rows() + _guide_rows() + _event_rows() + _restaurant_rows()


def add_demo_services(db: Session) -> int:
    """Insert the examples that are not there yet, and bring older copies up to date. Returns how many were added."""
    existing = {row.id: row for row in db.scalars(select(ServiceListing).where(ServiceListing.owner_id.is_(None)))}
    taken = set(db.scalars(select(ServiceListing.id)))
    start = (db.scalar(select(func.max(ServiceListing.position))) or 0) + 1
    added = 0
    for row in make_demo_services():
        if row["id"] in existing:
            existing[row["id"]].attributes = row["attributes"]  # for example new routes and prices
        elif row["id"] not in taken:
            db.add(ServiceListing(**{**row, "position": start + row["position"]}))
            added += 1
    db.commit()
    return added


def remove_demo_services(db: Session) -> tuple[int, int]:
    """Delete examples without bookings. Returns (removed, kept because booked)."""
    booked = set(db.scalars(select(ServiceBooking.listing_id)))
    removed = kept = 0
    for listing in db.scalars(select(ServiceListing)).all():
        if not listing.id.startswith(PREFIXES):
            continue
        if listing.id in booked:
            kept += 1
        else:
            db.delete(listing)
            removed += 1
    db.commit()
    return removed, kept
