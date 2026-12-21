"""Approximate map locations, from a place's city and area.

Pins are deliberately approximate: within a few hundred metres of the area's
centre, never the exact home, which guests get only after a host accepts.
"""

import hashlib

CITY_CENTRES = {
    "damascus": (33.5138, 36.2765),
    "aleppo": (36.2021, 37.1343),
    "homs": (34.7324, 36.7137),
    "hama": (35.1318, 36.7578),
    "latakia": (35.5317, 35.7900),
    "tartus": (34.8890, 35.8866),
    "palmyra": (34.5560, 38.2690),
}

# Area name as it starts in the English "where" text -> centre of that area.
AREAS = {
    "damascus": {"old city": (33.5106, 36.3066), "bab touma": (33.5136, 36.3166), "mezzeh": (33.5033, 36.2484),
                 "bloudan": (33.7290, 36.1310), "zabadani": (33.7245, 36.0977)},
    "aleppo": {"old city": (36.1990, 37.1600), "al-jdeideh": (36.2045, 37.1560), "aziziyeh": (36.2085, 37.1440),
               "countryside": (36.2700, 37.0300)},
    "hama": {"old city": (35.1340, 36.7520), "orontes": (35.1370, 36.7440), "countryside": (35.2000, 36.6500),
             "masyaf": (35.0650, 36.3420)},
    "homs": {"old city": (34.7300, 36.7200), "wadi al-nasara": (34.7830, 36.3200), "lake qattinah": (34.6700, 36.6000)},
    "latakia": {"corniche": (35.5200, 35.7700), "slunfeh": (35.5930, 36.1860), "kasab": (35.9230, 35.9880),
                "jableh": (35.3610, 35.9250), "ras al-bassit": (35.8460, 35.8320)},
    "tartus": {"corniche": (34.8930, 35.8770), "arwad": (34.8560, 35.8580), "countryside": (34.9300, 35.9600),
               "mashta al-helu": (34.8670, 36.2600), "safita": (34.8200, 36.1170)},
    "palmyra": {"near the ruins": (34.5510, 38.2700), "palm oasis": (34.5460, 38.2600)},
}

SPREAD = 0.004  # degrees, about 400 m: keeps pins apart without revealing the home


def approx_location(place_id: str, city: str, where: dict | None) -> tuple[float, float]:
    text = ((where or {}).get("en") or "").lower()
    centre = CITY_CENTRES.get(city, (34.8, 38.0))
    areas = AREAS.get(city, {})
    # The area the text STARTS with first ("Mezzeh, 10 minutes from the Old City" is Mezzeh), then any it mentions (BE3-16).
    found = next((point for area, point in areas.items() if text.startswith(area)), None) or next((point for area, point in areas.items() if area in text), None)
    centre = found or centre
    digest = hashlib.sha256(place_id.encode()).digest()
    dx = (digest[0] / 255 - 0.5) * 2 * SPREAD
    dy = (digest[1] / 255 - 0.5) * 2 * SPREAD
    return round(centre[0] + dy, 5), round(centre[1] + dx, 5)
