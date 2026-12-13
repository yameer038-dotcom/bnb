"""Photos of places, uploaded by their hosts."""

import secrets

from fastapi import APIRouter, Depends, HTTPException, Request
from sqlalchemy.orm import Session

from .auth import require_host
from .db import get_db
from .host import own_place
from .models import User
from .schemas import PlaceOut
from .storage import remove_files, uploads_dir

MAX_BYTES = 5 * 1024 * 1024
MAX_PHOTOS = 10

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
    extension = sniff(data)
    if extension is None:
        raise HTTPException(415, "bad_photo")
    name = f"{secrets.token_hex(16)}.{extension}"
    (uploads_dir() / name).write_bytes(data)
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
