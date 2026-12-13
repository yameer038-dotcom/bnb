"""Cities, types and the example places a new database starts with.

All places and prices are made up for the demo.
"""


def _pair(en, ar):
    return {"en": en, "ar": ar}


CITIES = {
    "damascus": {"name": _pair("Damascus", "دمشق"), "landmark": _pair("Umayyad Mosque", "الجامع الأموي"), "aliases": ["damas", "sham", "الشام", "دمشق"]},
    "aleppo": {"name": _pair("Aleppo", "حلب"), "landmark": _pair("The Citadel", "قلعة حلب"), "aliases": ["alep", "halab", "حلب"]},
    "homs": {"name": _pair("Homs", "حمص"), "landmark": _pair("Khalid ibn al-Walid Mosque", "جامع خالد بن الوليد"), "aliases": ["homs", "حمص"]},
    "hama": {"name": _pair("Hama", "حماة"), "landmark": _pair("The norias", "النواعير"), "aliases": ["hama", "حماة"]},
    "latakia": {"name": _pair("Latakia", "اللاذقية"), "landmark": _pair("The coast", "الساحل"), "aliases": ["latak", "lattak", "لاذقية"]},
    "tartus": {"name": _pair("Tartus", "طرطوس"), "landmark": _pair("Arwad Island", "جزيرة أرواد"), "aliases": ["tartus", "tartous", "طرطوس"]},
    "palmyra": {"name": _pair("Palmyra", "تدمر"), "landmark": _pair("The ancient arch", "قوس تدمر الأثري"), "aliases": ["palmyra", "tadmor", "تدمر"]},
}

TYPES = {
    "house": {"name": _pair("Old house", "بيت قديم"), "aliases": ["house", "بيت"]},
    "chalet": {"name": _pair("Chalet", "شاليه"), "aliases": ["chalet", "shaleh", "challeh", "شاليه"]},
    "farm": {"name": _pair("Farm", "مزرعة"), "aliases": ["farm", "مزرعة"]},
    "sea": {"name": _pair("Sea", "بحر"), "aliases": ["sea", "beach", "بحر"]},
}


def _place(id, type, city, price, guests, bedrooms, name, where, about):
    return {
        "id": id, "type": type, "city": city, "price": price,
        "max_guests": guests, "bedrooms": bedrooms,
        "name": _pair(*name), "where": _pair(*where), "about": _pair(*about),
    }


PLACES = [
    _place("courtyard-house", "house", "damascus", 45, 4, 2, ("Courtyard house", "بيت دمشقي بفناء"), ("Old City, Damascus", "دمشق القديمة"),
           ("A traditional house with a quiet courtyard, a fountain and citrus trees.", "بيت تقليدي بفناء هادئ ونافورة وأشجار حمضيات.")),
    _place("stone-house", "house", "aleppo", 40, 4, 2, ("Stone house", "بيت حجري"), ("Old City, Aleppo", "حلب القديمة"),
           ("Thick stone walls and arched windows near the old market.", "جدران حجرية سميكة ونوافذ مقوسة قرب السوق القديم.")),
    _place("valley-chalet", "chalet", "homs", 50, 6, 3, ("Valley chalet", "شاليه الوادي"), ("Wadi al-Nasara, Homs", "وادي النصارى، حمص"),
           ("A wooden chalet looking over a green valley.", "شاليه خشبي يطل على وادٍ أخضر.")),
    _place("riverside-farmhouse", "farm", "hama", 55, 8, 3, ("Riverside farmhouse", "مزرعة على النهر"), ("Countryside, Hama", "ريف حماة"),
           ("A farmhouse with a garden beside the river.", "بيت ريفي مع حديقة بجانب النهر.")),
    _place("sea-view-apartment", "sea", "latakia", 35, 4, 2, ("Sea view apartment", "شقة مطلة على البحر"), ("Corniche, Latakia", "الكورنيش، اللاذقية"),
           ("A bright apartment with the sea right outside.", "شقة مشرقة والبحر أمامها مباشرة.")),
    _place("mountain-chalet", "chalet", "latakia", 48, 5, 2, ("Mountain chalet", "شاليه جبلي"), ("Slunfeh, Latakia", "صلنفة، اللاذقية"),
           ("Cool mountain air among the pine trees.", "هواء جبلي منعش بين أشجار الصنوبر.")),
    _place("farm-with-pool", "farm", "tartus", 60, 10, 4, ("Farm with pool", "مزرعة مع مسبح"), ("Countryside, Tartus", "ريف طرطوس"),
           ("A large farm with a pool, good for families.", "مزرعة واسعة مع مسبح، مناسبة للعائلات.")),
    _place("desert-guesthouse", "house", "palmyra", 30, 3, 1, ("Desert guesthouse", "استراحة صحراوية"), ("Near the ruins, Palmyra", "قرب آثار تدمر"),
           ("A simple guesthouse a short walk from the ruins.", "استراحة بسيطة على مسافة قصيرة من الآثار.")),
]

WALLETS = ("shamcash", "syriatel", "mtn")
BOOKING_FEE_PERCENT = 10
