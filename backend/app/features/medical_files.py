"""Medical reports: a patient adds reports, X-rays and photos to a trip request (docs/medical-reports.md).

Only the patient who owns the trip, a doctor of the trip's clinic and admins can see a file; anyone
else is told there is no such trip. Files are kept under PRIVATE_DIR/medical with random names, never
under the public uploads, and every view, upload and deletion is written to an access log.
"""

import asyncio
import logging
import secrets
import threading
import time
import unicodedata
from datetime import datetime, timezone
from io import BytesIO
from pathlib import Path
from typing import Literal
from urllib.parse import quote, unquote

from fastapi import APIRouter, Depends, HTTPException, Request, Response
from fastapi.responses import FileResponse
from PIL import Image, ImageOps
from sqlalchemy import DateTime, String, func, select
from sqlalchemy.orm import Mapped, Session, mapped_column
from starlette.concurrency import run_in_threadpool

from ..auth import require_user
from ..availability import accept_lock
from ..clock import syria_today
from ..db import Base, get_db
from ..limits import MAX_ROWS
from ..models import User
from ..ratelimit import require
from .medical_trips import MedicalTrip
from .verification import private_dir

router = APIRouter(prefix="/api/medical/trips/{reference}/files", tags=["medical reports"])

MAX_BYTES = 10 * 1024 * 1024
MAX_FILES = 10
MAX_NAME = 120
MAX_PIXELS = 50_000_000  # a phone's "50 MP" picture; a small file can claim far more
BODY_SECONDS = 300  # to send 10 MB over a slow line; a stalled upload is dropped
ORPHAN_AFTER = 3600  # seconds a file may lie on disk without its row
_decoding = threading.Lock()
OPEN = ("requested", "confirmed")  # with an end date not yet past: files are added, and doctors read, only then
TYPES = {"pdf": "application/pdf", "jpg": "image/jpeg", "png": "image/png", "webp": "image/webp"}
Kind = Literal["report", "xray", "photo", "other"]


def _now() -> datetime:
    return datetime.now(timezone.utc)


class MedicalFile(Base):
    __tablename__ = "medical_files"

    id: Mapped[str] = mapped_column(String(32), primary_key=True)
    trip_reference: Mapped[str] = mapped_column(String(32), index=True)
    user_id: Mapped[int] = mapped_column(index=True)  # the patient
    kind: Mapped[str] = mapped_column(String(8))
    name: Mapped[str] = mapped_column(String(MAX_NAME))  # as the patient called it
    media_type: Mapped[str] = mapped_column(String(32))
    size: Mapped[int]
    stored_name: Mapped[str] = mapped_column(String(48))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_now)
    consent_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))


class MedicalAccessLog(Base):
    """Who did what with a trip's medical data, and when. No file names and no notes in it."""

    __tablename__ = "medical_access_log"

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(index=True)
    trip_reference: Mapped[str] = mapped_column(String(32), index=True)
    file_id: Mapped[str | None] = mapped_column(String(32))
    action: Mapped[str] = mapped_column(String(8))  # upload, view, delete, review
    at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_now)


def medical_dir() -> Path:
    folder = private_dir() / "medical"
    folder.mkdir(parents=True, exist_ok=True)
    return folder


def remove_stored(names: list[str]) -> None:
    """Delete files from disk. One that cannot be deleted is logged for the operator and the rest still go."""
    for name in names:
        try:
            (medical_dir() / name).unlink(missing_ok=True)
        except OSError:
            logging.getLogger("medical_files").error("could not delete the private file %s: delete it by hand", name)


def _is_open(trip: MedicalTrip) -> bool:
    return trip.status in OPEN and trip.end_date >= syria_today()


def sweep_orphans(db: Session) -> int:
    """Set aside files that no row points to (left when the server stopped between writing and saving, or between
    deleting the row and the file) in PRIVATE_DIR/medical-orphans, for the operator to look at. Never deletes: a
    server started on another or an older database would otherwise destroy real patients' files. A database that
    knows no file at all is taken to be such a one, and nothing moves. A new file stays: its row may be on the way."""
    known = set(db.scalars(select(MedicalFile.stored_name)))
    if not known:
        return 0
    cutoff = time.time() - ORPHAN_AFTER
    aside = private_dir() / "medical-orphans"
    moved = 0
    for path in medical_dir().iterdir():
        try:
            if path.name in known or not path.is_file() or path.stat().st_mtime >= cutoff:
                continue
            aside.mkdir(exist_ok=True)
            path.replace(aside / path.name)
            moved += 1
        except OSError:
            logging.getLogger("medical_files").warning("could not set aside the private file %s", path.name)
    return moved


def trip_for(db: Session, user: User, reference: str) -> tuple[MedicalTrip, str]:
    """The trip and what this person is to it: patient, doctor or admin. Everyone else: 404, as if there were no such trip.
    A doctor of the clinic is one only while the trip is open."""
    trip = db.get(MedicalTrip, reference)
    if trip is not None:
        if trip.user_id == user.id:
            return trip, "patient"
        from .medical_review import is_doctor_of

        if _is_open(trip) and is_doctor_of(db, user.id, trip.clinic_id):
            return trip, "doctor"
        if user.role == "admin":
            return trip, "admin"
    raise HTTPException(404, "request_not_found")


def log_access(db: Session, user: User, reference: str, action: str, file_id: str | None = None) -> None:
    """Add a line to the access log. The caller commits."""
    db.add(MedicalAccessLog(user_id=user.id, trip_reference=reference, file_id=file_id, action=action))


def _out(row: MedicalFile) -> dict:
    return {"id": row.id, "kind": row.kind, "name": row.name, "media_type": row.media_type, "size": row.size,
            "created_at": row.created_at.replace(tzinfo=timezone.utc)}


def _sniff(data: bytes) -> str | None:
    """pdf, jpg, png or webp, judged by the bytes, not by the name or the sent type."""
    if data.startswith(b"%PDF-"):
        return "pdf"
    if data.startswith(b"\xff\xd8\xff"):
        return "jpg"
    if data.startswith(b"\x89PNG\r\n\x1a\n"):
        return "png"
    if data[:4] == b"RIFF" and data[8:12] == b"WEBP":
        return "webp"
    return None


def _lossless_webp(data: bytes) -> bool:
    """A WebP keeps its pixels in a VP8L (lossless) or a "VP8 " (lossy) chunk; Pillow does not say which."""
    at = 12
    while at + 8 <= len(data):
        kind, size = data[at:at + 4], int.from_bytes(data[at + 4:at + 8], "little")
        if kind in (b"VP8L", b"VP8 "):
            return kind == b"VP8L"
        at += 24 if kind == b"ANMF" else 8 + size + (size & 1)  # an animation's frame holds its own chunks
    return False


def _plain_mode(image: Image.Image, extension: str) -> Image.Image:
    """A mode that can be saved without the file's side notes, grey staying grey and see-through staying see-through."""
    mode = image.mode
    if extension == "jpg":
        return image if mode in ("L", "RGB") else image.convert("RGB")
    transparent = image.has_transparency_data
    if extension == "webp":  # WebP has no grey mode
        return image.convert("RGBA" if transparent else "RGB")
    grey = mode in ("1", "L", "LA")
    if mode == "P":
        colours = image.getpalette() or []
        grey = colours[0::3] == colours[1::3] == colours[2::3]
    if mode in ("I;16", "I"):
        return image if mode == "I;16" else image.convert("I;16")
    if transparent:  # a "transparent colour" is a note beside the pixels: turn it into a real channel
        if mode in ("LA", "RGBA"):
            return image
        rgba = image.convert("RGBA")
        return rgba.convert("LA") if grey else rgba
    target = "L" if grey else "RGB"
    return image if mode == target else image.convert(target)


def _encode(image: Image.Image, extension: str, lossless: bool) -> bytes:
    """Save the pixels, within the 10 MB a file may be. A lossy picture is saved a little more coarsely until it fits;
    a lossless one is never made lossy, so one that does not fit is refused."""
    if extension == "png":
        attempts = [{"format": "PNG"}, {"format": "PNG", "optimize": True}]
    elif lossless:
        attempts = [{"format": "WEBP", "lossless": True, "exact": True}]
    else:
        kind = "JPEG" if extension == "jpg" else "WEBP"
        attempts = [{"format": kind, "quality": quality} for quality in (95, 90, 85, 75, 60, 40)]
    for options in attempts:
        out = BytesIO()
        image.save(out, **options)
        if out.tell() <= MAX_BYTES:
            return out.getvalue()
    raise HTTPException(413, "file_too_large")


def _clean_image(data: bytes, extension: str) -> bytes:
    """The same picture in the same format, saved again from its pixels: no GPS, time or phone model. It keeps its
    full size, its grey depth and, when it came lossless, every pixel: a doctor has to read it."""
    with _decoding:  # one at a time: a 50-megapixel picture takes a few hundred MB while it is open
        try:
            with Image.open(BytesIO(data)) as opened:
                if opened.width * opened.height > MAX_PIXELS:  # only the header has been read so far
                    raise HTTPException(413, "file_too_large")
                opened.load()
                try:
                    image = ImageOps.exif_transpose(opened)
                except Exception:  # damaged camera notes: keep the picture as it lies (the notes are dropped below)
                    image = opened
                image = _plain_mode(image, extension)
                image.info.clear()  # Pillow would write some of this back (comments, EXIF)
                return _encode(image, extension, extension == "webp" and _lossless_webp(data))
        except HTTPException:
            raise
        except Exception:  # Pillow fails in many ways on a damaged file
            raise HTTPException(415, "bad_file") from None


def _clean_name(name: str, extension: str) -> str:
    """The name to show and to download as: no folders, no control or direction-changing characters."""
    name = name.replace("\\", "/").rsplit("/", 1)[-1]
    name = "".join(c for c in name if unicodedata.category(c)[0] != "C").strip(" .")
    stem, dot, ending = name.rpartition(".")
    if not dot:
        stem, ending = name, ""
    accepted = ("jpg", "jpeg") if extension == "jpg" else (extension,)
    if ending.lower() not in accepted:  # the ending must say what the file really is (report.exe -> report.exe.pdf)
        stem, ending = name, extension
    return f"{stem[:MAX_NAME - len(ending) - 1] or 'file'}.{ending}"


def _count(db: Session, reference: str) -> int:
    return db.scalar(select(func.count()).select_from(MedicalFile).where(MedicalFile.trip_reference == reference))


def _may_add(db: Session, trip: MedicalTrip) -> None:
    if not _is_open(trip):
        raise HTTPException(409, "trip_closed")
    if _count(db, trip.reference) >= MAX_FILES:
        raise HTTPException(400, "too_many_files")


def _save(db: Session, user: User, reference: str, kind: str, name: str, data: bytes) -> dict:
    extension = _sniff(data)
    if extension is None:
        raise HTTPException(415, "bad_file_type")
    if extension != "pdf":
        data = _clean_image(data, extension)
    with accept_lock:  # the last check and the save together; account deletion holds the same lock
        db.refresh(user)
        if user.email.endswith("@deleted.invalid"):  # deleted while the file was arriving: keep nothing of theirs
            raise HTTPException(401, "sign_in")
        trip = db.get(MedicalTrip, reference, populate_existing=True)  # it may have been cancelled meanwhile
        if trip is None:
            raise HTTPException(404, "request_not_found")
        _may_add(db, trip)
        now = _now()
        row = MedicalFile(id=secrets.token_hex(16), trip_reference=reference, user_id=user.id, kind=kind,
                          name=_clean_name(name, extension), media_type=TYPES[extension], size=len(data),
                          stored_name=f"{secrets.token_hex(16)}.{extension}", created_at=now, consent_at=now)
        path = medical_dir() / row.stored_name
        try:
            path.write_bytes(data)
            db.add(row)
            log_access(db, user, reference, "upload", row.id)
            db.commit()
        except Exception:
            remove_stored([row.stored_name])  # no file without its row
            raise
        return _out(row)


@router.get("")
def list_files(reference: str, db: Session = Depends(get_db), user: User = Depends(require_user)):
    trip_for(db, user, reference)
    rows = db.scalars(select(MedicalFile).where(MedicalFile.trip_reference == reference)
                      .order_by(MedicalFile.created_at, MedicalFile.id).limit(MAX_ROWS))
    out = [_out(row) for row in rows]
    log_access(db, user, reference, "view")
    db.commit()
    return out


@router.post("", status_code=201)
async def upload_file(reference: str, request: Request, kind: Kind = "other", consent: bool = False,
                      db: Session = Depends(get_db), user: User = Depends(require_user)):
    """One file, sent as the request body. Only the patient adds files, and says each time that the doctor may see it.

    Its name comes URL-encoded in the X-File-Name header, not in the address: addresses are written to server logs."""
    trip, role = trip_for(db, user, reference)
    if role != "patient":
        raise HTTPException(404, "request_not_found")
    if not consent:
        raise HTTPException(403, "consent_needed")
    _may_add(db, trip)  # before reading the body
    require("medical_upload", user, per_user=40, per_ip=100)
    name = unquote(request.headers.get("x-file-name", ""))
    db.commit()  # give the database connection back: a slow or stalled upload must not hold one of the few there are
    data = bytearray()
    try:
        async with asyncio.timeout(BODY_SECONDS):
            async for chunk in request.stream():
                data += chunk
                if len(data) > MAX_BYTES:
                    raise HTTPException(413, "file_too_large")
    except TimeoutError:
        raise HTTPException(408, "bad_file") from None
    # _save checks the trip, the count and the account again. Off the event loop: decoding a picture must not stop every other request
    return await run_in_threadpool(_save, db, user, reference, kind, name, bytes(data))


def _file(db: Session, reference: str, file_id: str) -> MedicalFile:
    row = db.get(MedicalFile, file_id)
    if row is None or row.trip_reference != reference:
        raise HTTPException(404, "file_not_found")
    return row


@router.get("/{file_id}")
def get_file(reference: str, file_id: str, db: Session = Depends(get_db), user: User = Depends(require_user)):
    trip_for(db, user, reference)
    row = _file(db, reference, file_id)
    path = medical_dir() / row.stored_name
    if not path.is_file():
        raise HTTPException(404, "file_not_found")
    log_access(db, user, reference, "view", row.id)
    db.commit()
    disposition = "attachment" if row.media_type == TYPES["pdf"] else "inline"
    return FileResponse(path, media_type=row.media_type, headers={
        "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff",
        "Content-Disposition": f"{disposition}; filename*=UTF-8''{quote(row.name, safe='')}"})


@router.delete("/{file_id}", status_code=204)
def delete_file(reference: str, file_id: str, db: Session = Depends(get_db), user: User = Depends(require_user)):
    _, role = trip_for(db, user, reference)
    if role != "patient" and user.role != "admin":  # a doctor reads; an admin who is also a doctor may still delete
        raise HTTPException(404, "request_not_found")
    row = _file(db, reference, file_id)
    stored = row.stored_name
    db.delete(row)
    log_access(db, user, reference, "delete", file_id)
    db.commit()
    remove_stored([stored])
    return Response(status_code=204)
