"""Make the home page's background photos: small WebP files, and tiny previews.

    python tools/make_home_photos.py

Needs Pillow (a build tool only: pip install pillow). For each city it downloads the
Wikimedia photo named below (the same ones as on the credits page), and writes
frontend/public/home/<city>-1280.webp and -800.webp, each kept under about 150 KB,
plus frontend/src/homePhotos.json with a ~32px blurred-preview data URI and the credit.
"""

import base64
import io
import json
import urllib.request
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "frontend" / "public" / "home"
LIMIT = 150 * 1024
# Wikimedia only serves some thumbnail widths; 1920 is one, and we scale down from it.
PHOTOS = {
    "damascus": ("d/d7/Damascus%2C_Syria%2C_Street_in_the_Old_City_of_Damascus.jpg",
                 "https://commons.wikimedia.org/wiki/File:Damascus,_Syria,_Street_in_the_Old_City_of_Damascus.jpg",
                 "Vyacheslav Argenberg", "CC BY 4.0"),
    "hama": ("4/4e/Norias_of_Hama%2C_Syria.jpg", "https://commons.wikimedia.org/wiki/File:Norias_of_Hama,_Syria.jpg",
             "Vyacheslav Argenberg", "CC BY 4.0"),
    "latakia": ("8/8b/Sunset_in_slunfeh.jpg", "https://commons.wikimedia.org/wiki/File:Sunset_in_slunfeh.jpg",
                "M. Hussam reslan", "CC0"),
}


def fetch(path: str) -> Image.Image:
    name = path.split("/")[-1]
    url = f"https://upload.wikimedia.org/wikipedia/commons/thumb/{path}/1920px-{name}"
    request = urllib.request.Request(url, headers={"User-Agent": "SYRIAbnb-build/1.0 (photo resizing for a booking site)"})
    with urllib.request.urlopen(request, timeout=60) as response:
        return Image.open(io.BytesIO(response.read())).convert("RGB")


def webp(image: Image.Image, width: int, limit: int = LIMIT) -> bytes:
    height = round(image.height * width / image.width)
    small = image.resize((width, height), Image.LANCZOS)
    for quality in range(78, 30, -4):
        out = io.BytesIO()
        small.save(out, "WEBP", quality=quality, method=6)
        if out.tell() <= limit:
            return out.getvalue()
    return out.getvalue()


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    data = {}
    for city, (path, page, author, licence) in PHOTOS.items():
        image = fetch(path)
        sizes = {}
        for width in (1280, 800):
            body = webp(image, width)
            (OUT / f"{city}-{width}.webp").write_bytes(body)
            sizes[width] = len(body)
        preview = webp(image, 32, limit=2048)
        data[city] = {"page": page, "author": author, "licence": licence,
                      "preview": "data:image/webp;base64," + base64.b64encode(preview).decode()}
        print(f"{city}: 1280px {sizes[1280] // 1024} KB, 800px {sizes[800] // 1024} KB, preview {len(preview)} bytes")
    (ROOT / "frontend" / "src" / "homePhotos.json").write_text(json.dumps(data, indent=1), encoding="utf-8")


if __name__ == "__main__":
    main()
