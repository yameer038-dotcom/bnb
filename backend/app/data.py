"""Cities, types and the example places a new database starts with.

All places and prices are made up for the demo.
"""


def _text(en, ar, fr, de):
    return {"en": en, "ar": ar, "fr": fr, "de": de}


CITIES = {
    "damascus": {"name": _text("Damascus", "دمشق", "Damas", "Damaskus"), "landmark": _text("Umayyad Mosque", "الجامع الأموي", "Mosquée des Omeyyades", "Umayyaden-Moschee"), "aliases": ["damas", "sham", "shaam", "dimashq", "dimashk", "الشام", "شام", "دمشق", "bloudan", "بلودان", "zabadani", "زبداني", "bab touma", "باب توما", "mezzeh", "المزة"]},
    "aleppo": {"name": _text("Aleppo", "حلب", "Alep", "Aleppo"), "landmark": _text("The Citadel", "قلعة حلب", "La citadelle", "Die Zitadelle"), "aliases": ["alep", "halab", "7alab", "حلب"]},
    "homs": {"name": _text("Homs", "حمص", "Homs", "Homs"), "landmark": _text("Khalid ibn al-Walid Mosque", "جامع خالد بن الوليد", "Mosquée Khalid ibn al-Walid", "Chalid-ibn-al-Walid-Moschee"), "aliases": ["homs", "7oms", "7ems", "hums", "حمص", "wadi al nasara", "wadi nasara", "وادي النصارى"]},
    "hama": {"name": _text("Hama", "حماة", "Hama", "Hama"), "landmark": _text("The norias", "النواعير", "Les norias", "Die Wasserräder"), "aliases": ["hama", "7ama", "7amah", "hamah", "حماة", "حماه"]},
    "latakia": {"name": _text("Latakia", "اللاذقية", "Lattaquié", "Latakia"), "landmark": _text("The coast", "الساحل", "La côte", "Die Küste"), "aliases": ["latak", "lattak", "lattaq", "ladhiq", "lazkiye", "lazi2iye", "la2ziye", "la2zi2iye", "lad2iye", "لاذقية", "لاذقيه", "لادقية", "slunfeh", "slenfe", "صلنفة", "kasab", "kessab"]},
    "tartus": {"name": _text("Tartus", "طرطوس", "Tartous", "Tartus"), "landmark": _text("Arwad Island", "جزيرة أرواد", "L'île d'Arwad", "Die Insel Arwad"), "aliases": ["tartus", "tartous", "tartoos", "طرطوس", "safita", "صافيتا", "arwad", "ارواد"]},
    "palmyra": {"name": _text("Palmyra", "تدمر", "Palmyre", "Palmyra"), "landmark": _text("The ancient arch", "قوس تدمر الأثري", "L'arc antique", "Der antike Bogen"), "aliases": ["palmyr", "tadmor", "tadmur", "تدمر"]},
}

TYPES = {
    "house": {"name": _text("Old house", "بيت قديم", "Maison ancienne", "Altes Haus"), "aliases": ["house", "maison", "haus", "بيت", "bet", "beit", "bait", "bayt", "دار", "dar"]},
    "chalet": {"name": _text("Chalet", "شاليه", "Chalet", "Chalet"), "aliases": ["chalet", "shaleh", "challeh", "shale", "shalee", "shalet", "شاليه", "شالية", "cabin", "cabins"]},
    "farm": {"name": _text("Farm", "مزرعة", "Ferme", "Bauernhof"), "aliases": ["farm", "ferme", "bauernhof", "bauernhöfe", "مزرعة", "مزارع", "mazra3a", "mazra3", "mazraa", "mazra", "بستان", "bustan"]},
    "sea": {"name": _text("Sea", "بحر", "Mer", "Meer"), "aliases": ["sea", "beach", "seaside", "mer", "plage", "meer", "strand", "بحر", "شط", "شاطئ", "ba7r", "ba7er", "ba7ar", "bahr"]},
}


def _place(id, type, city, price, guests, bedrooms, name, where, about):
    return {
        "id": id, "type": type, "city": city, "price": price,
        "max_guests": guests, "bedrooms": bedrooms,
        "name": _text(*name), "where": _text(*where), "about": _text(*about),
    }


PLACES = [
    _place("courtyard-house", "house", "damascus", 45, 4, 2, ("Courtyard house", "بيت دمشقي بفناء", "Maison à patio", "Hofhaus"), ("Old City, Damascus", "دمشق القديمة", "Vieille ville, Damas", "Altstadt, Damaskus"),
           ("A traditional house with a quiet courtyard, a fountain and citrus trees.", "بيت تقليدي بفناء هادئ ونافورة وأشجار حمضيات.",
            "Une maison traditionnelle avec un patio calme, une fontaine et des agrumes.", "Ein traditionelles Haus mit ruhigem Innenhof, Brunnen und Zitrusbäumen.")),
    _place("stone-house", "house", "aleppo", 40, 4, 2, ("Stone house", "بيت حجري", "Maison en pierre", "Steinhaus"), ("Old City, Aleppo", "حلب القديمة", "Vieille ville, Alep", "Altstadt, Aleppo"),
           ("Thick stone walls and arched windows near the old market.", "جدران حجرية سميكة ونوافذ مقوسة قرب السوق القديم.",
            "Des murs épais en pierre et des fenêtres en arc près du vieux marché.", "Dicke Steinmauern und Bogenfenster nahe dem alten Markt.")),
    _place("valley-chalet", "chalet", "homs", 50, 6, 3, ("Valley chalet", "شاليه الوادي", "Chalet de la vallée", "Chalet im Tal"), ("Wadi al-Nasara, Homs", "وادي النصارى، حمص", "Wadi al-Nasara, Homs", "Wadi al-Nasara, Homs"),
           ("A wooden chalet looking over a green valley.", "شاليه خشبي يطل على وادٍ أخضر.",
            "Un chalet en bois avec vue sur une vallée verdoyante.", "Ein Holzchalet mit Blick auf ein grünes Tal.")),
    _place("riverside-farmhouse", "farm", "hama", 55, 8, 3, ("Riverside farmhouse", "مزرعة على النهر", "Ferme au bord de la rivière", "Bauernhaus am Fluss"), ("Countryside, Hama", "ريف حماة", "Campagne de Hama", "Umland von Hama"),
           ("A farmhouse with a garden beside the river.", "بيت ريفي مع حديقة بجانب النهر.",
            "Une maison de campagne avec un jardin au bord de la rivière.", "Ein Landhaus mit Garten am Fluss.")),
    _place("sea-view-apartment", "sea", "latakia", 35, 4, 2, ("Sea view apartment", "شقة مطلة على البحر", "Appartement vue mer", "Wohnung mit Meerblick"), ("Corniche, Latakia", "الكورنيش، اللاذقية", "Corniche, Lattaquié", "Corniche, Latakia"),
           ("A bright apartment with the sea right outside.", "شقة مشرقة والبحر أمامها مباشرة.",
            "Un appartement lumineux, face à la mer.", "Eine helle Wohnung direkt am Meer.")),
    _place("mountain-chalet", "chalet", "latakia", 48, 5, 2, ("Mountain chalet", "شاليه جبلي", "Chalet de montagne", "Bergchalet"), ("Slunfeh, Latakia", "صلنفة، اللاذقية", "Slunfeh, Lattaquié", "Slunfeh, Latakia"),
           ("Cool mountain air among the pine trees.", "هواء جبلي منعش بين أشجار الصنوبر.",
            "L'air frais de la montagne au milieu des pins.", "Frische Bergluft zwischen Kiefern.")),
    _place("farm-with-pool", "farm", "tartus", 60, 10, 4, ("Farm with pool", "مزرعة مع مسبح", "Ferme avec piscine", "Bauernhof mit Pool"), ("Countryside, Tartus", "ريف طرطوس", "Campagne de Tartous", "Umland von Tartus"),
           ("A large farm with a pool, good for families.", "مزرعة واسعة مع مسبح، مناسبة للعائلات.",
            "Une grande ferme avec piscine, idéale pour les familles.", "Ein großer Hof mit Pool, gut für Familien.")),
    _place("desert-guesthouse", "house", "palmyra", 30, 3, 1, ("Desert guesthouse", "استراحة صحراوية", "Maison d'hôtes du désert", "Gästehaus in der Wüste"), ("Near the ruins, Palmyra", "قرب آثار تدمر", "Près des ruines, Palmyre", "Nahe den Ruinen, Palmyra"),
           ("A simple guesthouse a short walk from the ruins.", "استراحة بسيطة على مسافة قصيرة من الآثار.",
            "Une maison d'hôtes simple à deux pas des ruines.", "Ein einfaches Gästehaus, nur ein kurzer Weg zu den Ruinen.")),
]

AMENITIES = ("solar", "wifi", "hot_water", "ac", "parking", "pool")
WALLETS = ("shamcash", "syriatel", "mtn")
BOOKING_FEE_PERCENT = 10

HEATING = ("none", "electric", "diesel", "wood", "gas")

# Power, water and heating of the example places, and whether they take families only.
_DETAILS = {
    "courtyard-house": {"power_hours": 8, "generator": False, "water_tank": True, "heating": "diesel", "families_only": False},
    "stone-house": {"power_hours": 6, "generator": True, "water_tank": True, "heating": "gas", "families_only": False},
    "valley-chalet": {"power_hours": 10, "generator": True, "water_tank": True, "heating": "wood", "families_only": False},
    "riverside-farmhouse": {"power_hours": 4, "generator": True, "water_tank": True, "heating": "wood", "families_only": True},
    "sea-view-apartment": {"power_hours": 12, "generator": False, "water_tank": True, "heating": "electric", "families_only": False},
    "mountain-chalet": {"power_hours": 8, "generator": False, "water_tank": True, "heating": "wood", "families_only": True},
    "farm-with-pool": {"power_hours": 6, "generator": True, "water_tank": True, "heating": "diesel", "families_only": True},
    "desert-guesthouse": {"power_hours": 4, "generator": True, "water_tank": True, "heating": "gas", "families_only": False},
}
# Places guests can also book for a day (for example a family day by the pool).
_DETAILS["farm-with-pool"].update(day_use_price=35, day_start="10:00", day_end="20:00")
_DETAILS["riverside-farmhouse"].update(day_use_price=30, day_start="10:00", day_end="19:00")
for _p in PLACES:
    _p.update(_DETAILS[_p["id"]])
