"""Collect freely licensed photos of each area from Wikimedia Commons.

    python tools/fetch_area_photos.py candidates.json

Writes candidates to review. Photos are of the area, not of any listing.
Only licences that allow reuse with credit are kept; the app shows each credit.
"""

import json
import re
import sys
import time
import urllib.error
import urllib.parse
import urllib.request

API = "https://commons.wikimedia.org/w/api.php"
AGENT = "SYRIAbnb-demo-photo-script/0.1 (demo app; area photos with credit)"
LICENCES = re.compile(r"^(CC0|Public domain|CC BY(-SA)? [0-9.]+)$", re.I)

# key -> searches. Keys are "city/type" or "city" for any type.
SEARCHES = {
    "latakia/sea": ["Latakia beach", "Latakia corniche", "Latakia sea"],
    "latakia/chalet": ["Slunfeh", "Kessab Syria", "Latakia mountains forest"],
    "latakia": ["Latakia city", "Latakia countryside"],
    "tartus/sea": ["Tartus corniche", "Arwad island", "Tartus beach"],
    "tartus": ["Safita", "Tartus countryside"],
    "damascus/house": ["Damascene house courtyard", "Old Damascus house", "Beit Nizam"],
    "damascus": ["Old City of Damascus street", "Bloudan", "Zabadani"],
    "aleppo/house": ["Aleppo old house courtyard", "Beit Ghazaleh"],
    "aleppo": ["Citadel of Aleppo", "Old city of Aleppo"],
    "homs/chalet": ["Wadi al-Nasara", "Marmarita", "Krak des Chevaliers"],
    "homs": ["Homs old city", "Khalid ibn al-Walid Mosque Homs"],
    "hama": ["Norias of Hama", "Orontes Hama", "Hama Syria"],
    "palmyra": ["Palmyra ruins", "Palmyra desert", "Palmyra Syria"],
}


def search(text: str) -> list[dict]:
    params = {
        "action": "query", "format": "json", "generator": "search", "gsrnamespace": 6, "gsrlimit": 12,
        "gsrsearch": f"{text} filetype:bitmap", "prop": "imageinfo", "iiprop": "url|mime|size|extmetadata",
        "iiurlwidth": 960, "iiextmetadatafilter": "LicenseShortName|Artist|LicenseUrl",
    }
    request = urllib.request.Request(f"{API}?{urllib.parse.urlencode(params)}", headers={"User-Agent": AGENT})
    for attempt in range(5):
        try:
            with urllib.request.urlopen(request, timeout=30) as response:
                pages = json.load(response).get("query", {}).get("pages", {}).values()
            break
        except urllib.error.HTTPError as error:
            if error.code != 429 or attempt == 4:
                raise
            time.sleep(int(error.headers.get("Retry-After") or 10 * (attempt + 1)))
    found = []
    for page in pages:
        info = page["imageinfo"][0]
        meta = info.get("extmetadata", {})
        licence = meta.get("LicenseShortName", {}).get("value", "")
        if info["mime"] != "image/jpeg" or info["width"] < 1000 or info["width"] < info["height"] or not LICENCES.match(licence):
            continue
        found.append({
            "title": page["title"],
            "url": info["thumburl"],
            "page": info["descriptionurl"],
            "author": re.sub(r"\s+", " ", re.sub(r"<[^>]+>", "", meta.get("Artist", {}).get("value", ""))).strip()[:80] or "Unknown",
            "licence": licence,
        })
    return found


def main(out: str) -> None:
    result = {}
    for key, texts in SEARCHES.items():
        seen, photos = set(), []
        for text in texts:
            for photo in search(text):
                if photo["title"] not in seen:
                    seen.add(photo["title"])
                    photos.append(photo)
            time.sleep(4)  # be gentle with the API
        result[key] = photos
        print(f"{key}: {len(photos)}")
    with open(out, "w", encoding="utf-8") as f:
        json.dump(result, f, ensure_ascii=False, indent=1)


if __name__ == "__main__":
    main(sys.argv[1])
