"""Photos of places, uploaded by their hosts.

Every upload is opened and saved again as WebP instead of being stored as sent. That removes the hidden
data phones put in photos (the exact GPS position, the time, the phone model: PRIV-05), turns the
picture upright, and makes two sizes: 1600 px for the page of a place and 400 px for lists (PERF-06).
"""

import secrets
from io import BytesIO

from PIL import Image, ImageOps, UnidentifiedImageError

from fastapi import APIRouter, Depends, HTTPException, Request
from starlette.concurrency import run_in_threadpool
from sqlalchemy.orm import Session

from .auth import require_host
from .db import get_db
from .host import own_place
from .models import User
from .schemas import PlaceOut
from .storage import remove_files, thumb_name, uploads_dir

MAX_BYTES = 5 * 1024 * 1024
MAX_PIXELS = 25_000_000  # a 12-megapixel phone picture is far below; a 31 KB file can claim 100 megapixels (BE3-01)
MAX_PHOTOS = 10
FULL_SIDE = 1600
SMALL_SIDE = 400

router = APIRouter(prefix="/api/host/places/{place_id}/photos")


def sniff(data: bytes) -> str | None:
    """The file extension for a JPEG, PNG or WebP image, judged by its bytes, not its name or header."""
    if data.startswith(b"\xff\xd8\xff"):
        return "jpg"
    if data.startswith(b"\x89PNG\r\n\x1a\n"):
        return "png"
    if data[:4] == b"RIFF" and data[8:12] == b"WEBP":
        return "webp"
    return None


def clean_copies(data: bytes) -> tuple[bytes, bytes]:
    """(full size, small size) as WebP, with no metadata. 415 bad_photo when the bytes are not a real image."""
    try:
        with Image.open(BytesIO(data)) as opened:
            if opened.width * opened.height > MAX_PIXELS:  # only the header has been read so far
                raise HTTPException(413, "photo_too_big")
            opened.load()
            try:
                image = ImageOps.exif_transpose(opened)
            except Exception:  # damaged camera notes: keep the picture as it lies
                image = opened
            if image.mode in ("RGBA", "LA") or (image.mode == "P" and "transparency" in image.info):
                rgba = image.convert("RGBA")
                flat = Image.new("RGB", rgba.size, "white")
                flat.paste(rgba, mask=rgba.getchannel("A"))
                image = flat
            else:
                image = image.convert("RGB")
    except (UnidentifiedImageError, OSError, ValueError, Image.DecompressionBombError):
        raise HTTPException(415, "bad_photo") from None
    copies = []
    for side in (FULL_SIDE, SMALL_SIDE):
        copy = image.copy()
        copy.thumbnail((side, side))
        out = BytesIO()
        copy.save(out, "WEBP", quality=82)  # nothing but pixels is written
        copies.append(out.getvalue())
    return copies[0], copies[1]


async def _read_limited(request: Request) -> bytes:
    data = bytearray()
    async for chunk in request.stream():
        data += chunk
        if len(data) > MAX_BYTES:
            raise HTTPException(413, "photo_too_big")
    return bytes(data)


@router.post("", response_model=PlaceOut, status_code=201)
async def add_photo(place_id: str, request: Request, db: Session = Depends(get_db), host: User = Depends(require_host)):
    place = own_place(place_id, db, host)
    if len(place.photos) >= MAX_PHOTOS:
        raise HTTPException(400, "too_many_photos")
    data = await _read_limited(request)
    db.refresh(place)  # another upload may have finished while this one arrived (BE3-19)
    if len(place.photos) >= MAX_PHOTOS:
        raise HTTPException(400, "too_many_photos")
    extension = sniff(data)
    if extension is None:
        raise HTTPException(415, "bad_photo")
    full, small = await run_in_threadpool(clean_copies, data)  # the decoding must not stop every other request
    db.refresh(place)  # and again: another upload may have finished while this one was being decoded (BE3-19)
    if len(place.photos) >= MAX_PHOTOS:
        raise HTTPException(400, "too_many_photos")
    name = f"{secrets.token_hex(16)}.webp"
    (uploads_dir() / name).write_bytes(full)
    (uploads_dir() / thumb_name(name)).write_bytes(small)
    place.photos = [*place.photos, name]
    db.commit()
    return place


def _own_photo(place_id: str, name: str, db: Session, host: User):
    place = own_place(place_id, db, host)
    if name not in place.photos:
        raise HTTPException(404, "photo_not_found")
    return place


@router.post("/{name}/cover", response_model=PlaceOut)
def make_cover(place_id: str, name: str, db: Session = Depends(get_db), host: User = Depends(require_host)):
    place = _own_photo(place_id, name, db, host)
    place.photos = [name, *(p for p in place.photos if p != name)]
    db.commit()
    return place


@router.delete("/{name}", response_model=PlaceOut)
def remove_photo(place_id: str, name: str, db: Session = Depends(get_db), host: User = Depends(require_host)):
    place = _own_photo(place_id, name, db, host)
    place.photos = [p for p in place.photos if p != name]
    db.commit()
    remove_files([name])
    return place
