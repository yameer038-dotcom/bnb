"""The verified tick: a real person checked this host, once, and again every year.

One tick per host, for everything they offer, with checks that depend on what that is:
- everyone: WhatsApp number confirmed by code (the account's verified phone), an ID card
  or passport (front and back) and a selfie holding it;
- homes: one proof (title deed, court ruling, registered lease with the owner's OK, or a
  recent electricity or water bill in their name) and a 10-minute video call;
- cars: the car's registration in their name, its insurance, and a photo of the car with
  today's date on paper and the plate showing;
- drivers: a driving licence and a short video call;
- guides: a short video call, and a Ministry of Tourism guide card if they have one,
  which adds "Licensed guide" under the tick.

The host goes through 4 steps (phone, ID and selfie, proof, video call slot) and sends it.
An admin approves it, asks for a fix, or rejects it, with a reason for the last two;
an admin can also remove a tick (its listings go offline until it is given back).
Homes, cars, drivers and guides go live only once their host is verified.

A tick lasts 12 months, and is asked for again when the host's phone or a home's address
changes. ID, selfie and proof photos are kept outside the public uploads, seen only by
admins, and deleted 30 days after the decision; what was checked, when and by whom stays.
"""

import os
import secrets
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Request
from fastapi.responses import FileResponse
from pydantic import BaseModel, Field
from sqlalchemy import JSON, DateTime, ForeignKey, String, and_, or_, select
from sqlalchemy.orm import Mapped, Session, mapped_column

from ..legal import TERMS_VERSION
from ..limits import MAX_ROWS
from ..ratelimit import require
from ..auth import require_admin, require_host
from ..clock import syria_today
from ..db import Base, get_db
from ..models import BookingRecord, Place, User

router = APIRouter(prefix="/api")

VALID_FOR = timedelta(days=365)
KEEP_PHOTOS_FOR = timedelta(days=30)
MAX_BYTES = 8 * 1024 * 1024
SLOT_DAYS, SLOT_START, SLOT_END = 7, 10, 18  # video call slots: the next 7 days, 10:00 to 18:00, every 30 minutes
Status = Literal["not_started", "waiting", "verified", "needs_fix", "removed"]
# What each kind of offer must show, besides the ID and selfie everyone shows.
PROOFS = {
    "home": ["home_proof"],
    "car": ["car_registration", "car_insurance", "car_photo"],
    "driver": ["driving_licence"],
    "guide": [],  # the guide card is optional
}
NEEDS_CALL = {"home", "driver", "guide"}
HOME_PROOF_TYPES = ("title_deed", "court_ruling", "registered_lease", "utility_bill")
SLOTS = ("id_front", "id_back", "selfie", "home_proof", "car_registration", "car_insurance", "car_photo",
         "driving_licence", "guide_card")
CHECKS = ("name_matches", "face_matches", "proof_matches", "call_done")


def _now() -> datetime:
    return datetime.now(timezone.utc)


def _utc(value: datetime | None) -> datetime | None:
    return value.replace(tzinfo=timezone.utc) if value is not None and value.tzinfo is None else value


class Verification(Base):
    __tablename__ = "verifications"

    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"), primary_key=True)
    status: Mapped[str] = mapped_column(String(16), default="not_started")
    files: Mapped[dict] = mapped_column(JSON, default=dict)  # slot -> file name in the private folder
    home_proof_type: Mapped[str | None] = mapped_column(String(24))
    call_slot: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    offers: Mapped[list] = mapped_column(JSON, default=list)  # home, car, driver, guide: when sent
    sent_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    decided_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    files_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))  # the newest upload: the 30 days of the photos count from it too
    reason: Mapped[str | None] = mapped_column(String(500))  # for a fix, a rejection or a removal
    verified_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    licensed_guide: Mapped[bool] = mapped_column(default=False)
    checked: Mapped[list] = mapped_column(JSON, default=list)  # the admin's checklist at the last approval
    offline: Mapped[list] = mapped_column(JSON, default=list)  # listings taken offline by a removal
    # While a verified host adds a new kind of offer (a guide, say), the tick stays on what was already checked (E2E-08).
    kept_offers: Mapped[list | None] = mapped_column(JSON, default=list)
    # When the call time was picked: a time a host picks but never sends (SEC-06) is given back after HOLD_HOURS.
    call_slot_picked_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    history: Mapped[list] = mapped_column(JSON, default=list)  # what was decided, when and by whom


def private_dir() -> Path:
    """ID and proof photos: never under the public uploads."""
    folder = Path(os.environ.get("PRIVATE_DIR") or Path(__file__).resolve().parents[2] / "private")
    folder.mkdir(parents=True, exist_ok=True)
    return folder


def get_verification(db: Session, user_id: int) -> Verification:
    row = db.get(Verification, user_id)
    if row is None:
        row = Verification(user_id=user_id, status="not_started", files={}, offers=[], checked=[], offline=[], history=[])
        db.add(row)
        db.flush()
    return row


def expired(row: Verification | None) -> bool:
    return bool(row and row.status == "verified" and row.verified_at and _utc(row.verified_at) + VALID_FOR < _now())


def keeps_tick(row: Verification | None) -> bool:
    """Verified before, now checking a new kind of offer: the tick stays on the offers already checked."""
    return bool(row and row.kept_offers and row.status in ("needs_fix", "waiting") and row.verified_at
                and _utc(row.verified_at) + VALID_FOR >= _now())


def is_verified(db: Session, user_id: int | None) -> bool:
    if user_id is None:
        return False
    row = db.get(Verification, user_id)
    return bool(row and ((row.status == "verified" and not expired(row)) or keeps_tick(row)))


def require_verified(db: Session, user: User, offer: str | None = None) -> None:
    """Homes, cars, drivers and guides go live only once their host is verified for that kind of offer."""
    if not is_verified(db, user.id):
        raise HTTPException(400, "not_verified")
    row = db.get(Verification, user.id)
    if keeps_tick(row):  # a new offer is being checked: only what was checked before may go live
        if offer and offer not in row.kept_offers:
            raise HTTPException(400, "not_verified")
        return
    if offer and row.offers and offer not in row.offers:
        # Checked for something else (a home, say): a car, driver or guide needs its own proofs first.
        # The tick stays on the home meanwhile (E2E-08); only the new offer waits.
        row.kept_offers = list(row.offers)
        row.status, row.reason = "needs_fix", "new_offer"
        row.history = [*row.history, {"at": _now().isoformat(), "by": None, "action": "recheck", "reason": "new_offer"}]
        db.commit()
        raise HTTPException(400, "not_verified")


def offers_of(db: Session, user_id: int) -> list[str]:
    """What the host offers, from their listings: home, car, driver, guide."""
    from .services.models import ServiceListing

    offers = []
    if db.scalar(select(Place.id).where(Place.owner_id == user_id).limit(1)):
        offers.append("home")
    kinds = set(db.scalars(select(ServiceListing.service).where(ServiceListing.owner_id == user_id)))
    for service, offer in (("car_rental", "car"), ("transport", "driver"), ("guides", "guide")):
        if service in kinds:
            offers.append(offer)
    return offers or ["home"]


def needed(offers: list[str]) -> list[str]:
    slots = ["id_front", "id_back", "selfie"]
    for offer in offers:
        slots += PROOFS[offer]
    return list(dict.fromkeys(slots))


HOLD_HOURS = 48  # a picked call time is kept this long for a host who has not sent the request yet


def hold_lapsed(row: Verification, now: datetime | None = None) -> bool:
    """The host picked a call time, did not send the request in time, and the time went back to the others."""
    return bool(row.call_slot and row.status in ("not_started", "needs_fix") and row.call_slot_picked_at
                and _utc(row.call_slot_picked_at) < (now or _now()) - timedelta(hours=HOLD_HOURS))


def effective_slot(row: Verification) -> datetime | None:
    return None if hold_lapsed(row) else row.call_slot


def stale_call(row: Verification) -> bool:
    """A call from before the last tick does not count for a new check (after expiry or a recheck)."""
    return bool((expired(row) or row.status == "needs_fix") and row.verified_at and row.call_slot
                and _utc(row.call_slot) <= _utc(row.verified_at))


def steps(user: User, row: Verification, offers: list[str]) -> dict:
    files = row.files or {}
    proofs = [s for s in needed(offers) if s not in ("id_front", "id_back", "selfie")]
    call_needed = bool(NEEDS_CALL & set(offers))
    return {
        "phone": bool(user.phone_verified),
        "id": all(files.get(s) for s in ("id_front", "id_back", "selfie")),
        "proof": all(files.get(s) for s in proofs) and ("home" not in offers or bool(row.home_proof_type)),
        "call": (not call_needed) or (effective_slot(row) is not None and not stale_call(row)),
    }


def recheck(db: Session, user_id: int, why: str) -> None:
    """A verified host changed their phone or a home's address: the tick has to be given again."""
    row = db.get(Verification, user_id)
    if row and (row.status == "verified" or keeps_tick(row)):
        row.kept_offers = []  # a new phone or address: the whole tick is checked again
        row.status, row.reason = "needs_fix", why
        row.history = [*row.history, {"at": _now().isoformat(), "by": None, "action": "recheck", "reason": why}]


def purge_old_photos(db: Session) -> None:
    """Delete ID and proof photos 30 days after the last decision or the last upload, whichever is newer, for everyone who is
    not waiting for a decision: also hosts asked to fix something who never came back, and hosts who never sent (BE4-09). A
    host renewing an expired tick has just uploaded, so those photos stay (BE4-10)."""
    cutoff = _now() - KEEP_PHOTOS_FOR
    for row in db.scalars(select(Verification)):
        if not row.files or row.status == "waiting":
            continue
        dates = [_utc(d) for d in (row.decided_at, row.files_at) if d is not None]
        if not dates:  # photos from before this was recorded: the 30 days start now
            row.files_at = _now()
            continue
        if max(dates) < cutoff:
            for name in row.files.values():
                (private_dir() / name).unlink(missing_ok=True)
            row.files = {}
    db.commit()


# ---- the host's side ----


class VerificationOut(BaseModel):
    status: Status
    reason: str | None
    offers: list[str]
    needed: list[str]  # the photo slots this host must fill
    have: list[str]  # the slots filled
    home_proof_type: str | None
    call_slot: datetime | None
    call_needed: bool
    steps: dict[str, bool]
    done: int
    verified_at: datetime | None
    expires_at: datetime | None
    licensed_guide: bool
    consent: bool = False


def _out(db: Session, user: User, row: Verification) -> VerificationOut:
    offers = row.offers if row.status in ("waiting", "verified") and row.offers else offers_of(db, user.id)
    s = steps(user, row, offers)
    status, reason = row.status, row.reason
    if expired(row):
        status, reason = "needs_fix", "expired"
    verified_at = _utc(row.verified_at)
    return VerificationOut(
        status=status, reason=reason, offers=offers, needed=needed(offers), have=sorted(k for k, v in (row.files or {}).items() if v),
        home_proof_type=row.home_proof_type, call_slot=_utc(effective_slot(row)), call_needed=bool(NEEDS_CALL & set(offers)),
        steps=s, done=sum(s.values()), verified_at=verified_at,
        expires_at=verified_at + VALID_FOR if verified_at else None, licensed_guide=bool(row.licensed_guide),
        consent=has_consent(row),
    )


@router.get("/verification", response_model=VerificationOut)
def my_verification(db: Session = Depends(get_db), host: User = Depends(require_host)):
    row = get_verification(db, host.id)
    db.commit()
    return _out(db, host, row)


def has_consent(row: Verification) -> bool:
    """The host agreed that staff look at the ID photos and papers, and how long they are kept (LEGAL-01)."""
    return any(entry.get("action") == "consent" for entry in row.history or [])


@router.put("/verification/consent", response_model=VerificationOut)
def give_consent(db: Session = Depends(get_db), host: User = Depends(require_host)):
    row = get_verification(db, host.id)
    if not has_consent(row):
        row.history = [*row.history, {"at": _now().isoformat(), "by": host.id, "action": "consent", "version": TERMS_VERSION}]
        db.commit()
    return _out(db, host, row)


def _editable(row: Verification) -> None:
    if row.status in ("waiting", "verified") and not expired(row):
        raise HTTPException(409, "already_sent")
    if row.status == "removed":
        raise HTTPException(403, "removed")


def _sniff(data: bytes) -> str | None:
    if data.startswith(b"\xff\xd8\xff"):
        return "jpg"
    if data.startswith(b"\x89PNG\r\n\x1a\n"):
        return "png"
    if data[:4] == b"RIFF" and data[8:12] == b"WEBP":
        return "webp"
    if data.startswith(b"%PDF-"):
        return "pdf"
    return None


@router.put("/verification/files/{slot}", response_model=VerificationOut)
async def upload(slot: str, request: Request, db: Session = Depends(get_db), host: User = Depends(require_host)):
    """One photo (or PDF) for a slot, sent as the request body. Replaces the slot's earlier file."""
    if slot not in SLOTS:
        raise HTTPException(404, "no_such_slot")
    row = get_verification(db, host.id)
    _editable(row)
    if not has_consent(row):
        raise HTTPException(403, "consent_needed")
    data = bytearray()
    async for chunk in request.stream():
        data += chunk
        if len(data) > MAX_BYTES:
            raise HTTPException(413, "file_too_big")
    extension = _sniff(bytes(data))
    if extension is None:
        raise HTTPException(415, "bad_file")
    name = f"{secrets.token_hex(16)}.{extension}"
    (private_dir() / name).write_bytes(bytes(data))
    if old := (row.files or {}).get(slot):
        (private_dir() / old).unlink(missing_ok=True)
    row.files = {**(row.files or {}), slot: name}
    row.files_at = _now()
    db.commit()
    return _out(db, host, row)


class ProofType(BaseModel):
    home_proof_type: Literal[HOME_PROOF_TYPES]


@router.put("/verification/home-proof-type", response_model=VerificationOut)
def set_proof_type(body: ProofType, db: Session = Depends(get_db), host: User = Depends(require_host)):
    row = get_verification(db, host.id)
    _editable(row)
    row.home_proof_type = body.home_proof_type
    db.commit()
    return _out(db, host, row)


def free_slots(db: Session, now: datetime | None = None) -> list[datetime]:
    """Video call times: the next days, every 30 minutes in Damascus working hours, minus booked ones."""
    damascus = timezone(timedelta(hours=3))
    now = (now or _now()).astimezone(damascus)
    cutoff = _now() - timedelta(hours=HOLD_HOURS)
    holds = select(Verification.call_slot).where(Verification.call_slot.is_not(None), or_(
        Verification.status == "waiting",  # sent: kept until the admin decides
        and_(Verification.status.in_(("not_started", "needs_fix")),
             or_(Verification.call_slot_picked_at.is_(None), Verification.call_slot_picked_at >= cutoff))))
    taken = {_utc(s) for s in db.scalars(holds)}
    out = []
    for d in range(1, SLOT_DAYS + 1):
        day = (now + timedelta(days=d)).date()
        for half in range(SLOT_START * 2, SLOT_END * 2):
            at = datetime(day.year, day.month, day.day, half // 2, 30 * (half % 2), tzinfo=damascus).astimezone(timezone.utc)
            if at not in taken:
                out.append(at)
    return out


@router.get("/verification/slots")
def slots(db: Session = Depends(get_db), host: User = Depends(require_host)) -> list[datetime]:
    return free_slots(db)


class Slot(BaseModel):
    at: datetime


@router.put("/verification/call", response_model=VerificationOut)
def pick_call(body: Slot, db: Session = Depends(get_db), host: User = Depends(require_host)):
    require("call_slot", host, per_user=10, per_ip=30, seconds=86400)
    row = get_verification(db, host.id)
    _editable(row)
    at = _utc(body.at)
    if at not in free_slots(db) and at != _utc(effective_slot(row)):
        raise HTTPException(409, "slot_taken")
    row.call_slot, row.call_slot_picked_at = at, _now()
    db.commit()
    return _out(db, host, row)


@router.post("/verification/send", response_model=VerificationOut)
def send(db: Session = Depends(get_db), host: User = Depends(require_host)):
    """All 4 steps done: it goes to the admin's queue."""
    row = get_verification(db, host.id)
    _editable(row)
    offers = offers_of(db, host.id)
    if not all(steps(host, row, offers).values()):
        raise HTTPException(400, "steps_missing")
    row.status, row.offers, row.sent_at, row.reason = "waiting", offers, _now(), None
    row.history = [*row.history, {"at": _now().isoformat(), "by": host.id, "action": "sent"}]
    db.commit()
    return _out(db, host, row)


# ---- what guests see ----


def public_tick(db: Session, user_id: int | None) -> dict | None:
    """For listing pages: verified since when, and what was checked."""
    if not is_verified(db, user_id):
        return None
    row = db.get(Verification, user_id)
    offers = (row.kept_offers if row.status != "verified" else row.offers) or ["home"]
    checks = ["id"]
    if "home" in offers:
        checks.append("home_call")
    if "car" in offers:
        checks.append("car_papers")
    if "driver" in offers:
        checks.append("licence")
    if ("driver" in offers or "guide" in offers) and "home" not in offers:
        checks.append("call")
    checks.append("whatsapp")
    return {"since": _utc(row.verified_at).isoformat(), "checks": checks, "licensed_guide": bool(row.licensed_guide)}


# ---- the admin's side ----


class QueueItem(BaseModel):
    user_id: int
    name: str
    status: str
    offers: list[str]
    listing: str | None  # one listing's name, for the queue
    city: str | None
    sent_at: datetime | None
    call_slot: datetime | None


def _listing(db: Session, user_id: int) -> tuple[str | None, str | None]:
    from .services.models import ServiceListing

    place = db.scalars(select(Place).where(Place.owner_id == user_id).order_by(Place.position)).first()
    if place:
        return place.name.get("en") or next(iter(place.name.values()), None), place.city
    other = db.scalars(select(ServiceListing).where(ServiceListing.owner_id == user_id)).first()
    return (other.title.get("en") or next(iter(other.title.values()), None), other.city) if other else (None, None)


def _item(db: Session, row: Verification) -> QueueItem:
    user = db.get(User, row.user_id)
    listing, city = _listing(db, row.user_id)
    return QueueItem(user_id=row.user_id, name=user.name, status="needs_fix" if expired(row) else row.status, offers=row.offers or offers_of(db, row.user_id),
                     listing=listing, city=city, sent_at=_utc(row.sent_at), call_slot=_utc(row.call_slot))


@router.get("/admin/verifications", response_model=list[QueueItem])
def queue(status: Status = "waiting", db: Session = Depends(get_db), admin: User = Depends(require_admin)):
    purge_old_photos(db)
    rows = db.scalars(select(Verification).where(Verification.status == status).order_by(Verification.sent_at).limit(MAX_ROWS)).all()
    return [_item(db, row) for row in rows]


class Detail(QueueItem):
    email: str
    phone: str | None
    phone_verified: bool
    files: dict[str, str]  # slot -> URL the admin can open
    home_proof_type: str | None
    reason: str | None
    checked: list[str]
    licensed_guide: bool
    verified_at: datetime | None
    history: list[dict]


@router.get("/admin/verifications/{user_id}", response_model=Detail)
def detail(user_id: int, db: Session = Depends(get_db), admin: User = Depends(require_admin)):
    row = db.get(Verification, user_id)
    if row is None:
        raise HTTPException(404, "not_found")
    user = db.get(User, user_id)
    return Detail(**_item(db, row).model_dump(), email=user.email, phone=user.phone, phone_verified=bool(user.phone_verified),
                  files={slot: f"/api/admin/verifications/{user_id}/files/{slot}" for slot, name in (row.files or {}).items() if name},
                  home_proof_type=row.home_proof_type, reason=row.reason, checked=row.checked or [],
                  licensed_guide=bool(row.licensed_guide), verified_at=_utc(row.verified_at), history=row.history or [])


@router.get("/admin/verifications/{user_id}/files/{slot}")
def file(user_id: int, slot: str, db: Session = Depends(get_db), admin: User = Depends(require_admin)):
    row = db.get(Verification, user_id)
    name = (row.files or {}).get(slot) if row else None
    path = private_dir() / name if name else None
    if not path or not path.exists():
        raise HTTPException(404, "not_found")
    return FileResponse(path, headers={"Cache-Control": "no-store"})


class Decision(BaseModel):
    action: Literal["approve", "fix", "reject"]
    reason: str = Field("", max_length=500)
    checked: list[Literal[CHECKS]] = []
    licensed_guide: bool = False


def _set_live(db: Session, ids: list[str], status: str) -> None:
    from .services.models import ServiceListing

    for listing_id in ids:
        row = db.get(Place, listing_id) or db.get(ServiceListing, listing_id)
        if row is not None and row.status in ("live", "draft"):
            row.status = status


def _live_listings(db: Session, user_id: int) -> list[str]:
    from .services.models import ServiceListing

    places = db.scalars(select(Place.id).where(Place.owner_id == user_id, Place.status == "live")).all()
    services = db.scalars(select(ServiceListing.id).where(ServiceListing.owner_id == user_id, ServiceListing.status == "live",
                                                          ServiceListing.service.in_(("car_rental", "transport", "guides")))).all()
    return [*places, *services]


@router.post("/admin/verifications/{user_id}/decide", response_model=Detail)
def decide(user_id: int, body: Decision, db: Session = Depends(get_db), admin: User = Depends(require_admin)):
    row = db.get(Verification, user_id)
    if row is None or row.status != "waiting":
        raise HTTPException(409, "not_waiting")
    reason = body.reason.strip()
    if body.action in ("fix", "reject") and not reason:
        raise HTTPException(400, "reason_needed")
    if body.action == "approve":
        if not db.get(User, user_id).phone_verified:
            raise HTTPException(409, "phone_not_verified")  # the number the host confirmed may have been swapped meanwhile (BE4-16)
        required = set(CHECKS) - ({"call_done"} if not (NEEDS_CALL & set(row.offers or [])) else set())
        if not required <= set(body.checked):  # every needed check, more is fine (BE4-S9)
            raise HTTPException(400, "checklist_incomplete")
        row.status, row.reason, row.verified_at, row.checked = "verified", None, _now(), list(body.checked)
        row.kept_offers = []
        row.licensed_guide = bool(body.licensed_guide and "guide" in (row.offers or []))
        _set_live(db, row.offline or [], "live")  # back online after a removal was fixed
        row.offline = []
    elif body.action == "fix":
        row.status, row.reason = "needs_fix", reason
    elif row.kept_offers:
        # Only the new offer (a guide, say) was refused: the host goes back to what was checked before, tick and all (BE4-12).
        row.status, row.reason, row.offers, row.kept_offers = "verified", None, list(row.kept_offers), []
    else:
        row.status, row.reason, row.kept_offers = "removed", reason, []
    row.decided_at = _now()
    row.history = [*row.history, {"at": _now().isoformat(), "by": admin.id, "by_name": admin.name, "action": body.action,
                                  "reason": reason or None, "checked": list(body.checked)}]
    db.commit()
    return detail(user_id, db, admin)


@router.post("/admin/verifications/{user_id}/reopen", response_model=Detail)
def reopen(user_id: int, db: Session = Depends(get_db), admin: User = Depends(require_admin)):
    """Let a host whose tick was removed (or whose request was rejected) send a new request (TRUST-02).
    Listings taken offline stay offline until the new request is approved."""
    row = db.get(Verification, user_id)
    if row is None or row.status != "removed":
        raise HTTPException(409, "not_removed")
    row.status, row.reason = "needs_fix", "reopened"
    row.history = [*row.history, {"at": _now().isoformat(), "by": admin.id, "by_name": admin.name, "action": "reopen"}]
    db.commit()
    return detail(user_id, db, admin)


class Removal(BaseModel):
    reason: str = Field(min_length=3, max_length=500)


class Affected(BaseModel):
    reference: str
    name: str | None
    phone: str | None  # the guest's verified phone, or the person staying
    listing: str
    check_in: str


@router.post("/admin/verifications/{user_id}/remove")
def remove(user_id: int, body: Removal, db: Session = Depends(get_db), admin: User = Depends(require_admin)) -> dict:
    """Take a tick away: the host's listings go offline until it is given back. Returns the guests to tell."""
    row = db.get(Verification, user_id)
    if row is None or not (row.status == "verified" or keeps_tick(row)):
        raise HTTPException(409, "not_verified")
    offline = _live_listings(db, user_id)
    _set_live(db, offline, "draft")
    row.status, row.reason, row.offline, row.decided_at = "removed", body.reason.strip(), offline, _now()
    row.kept_offers = []
    row.history = [*row.history, {"at": _now().isoformat(), "by": admin.id, "by_name": admin.name, "action": "remove", "reason": body.reason.strip()}]
    today = syria_today()
    bookings = db.scalars(select(BookingRecord).join(Place, BookingRecord.place_id == Place.id).where(
        Place.owner_id == user_id, BookingRecord.status.in_(("pending", "accepted")), BookingRecord.check_out >= today)).all()
    affected = []
    for b in bookings:
        guest = db.get(User, b.guest_id) if b.guest_id else None
        place = db.get(Place, b.place_id)
        phone = b.for_phone or (guest.phone if guest and guest.phone_verified else None)
        affected.append(Affected(reference=b.reference, name=b.for_name or (guest.name if guest else None), phone=phone,
                                 listing=place.name.get("en") or place.id, check_in=str(b.check_in)).model_dump())
    from .services.models import ServiceBooking, ServiceListing

    for b, listing in db.execute(select(ServiceBooking, ServiceListing).join(ServiceListing, ServiceBooking.listing_id == ServiceListing.id).where(
            ServiceListing.owner_id == user_id, ServiceBooking.status.in_(("pending", "accepted")), ServiceBooking.end_date >= today)):
        guest = db.get(User, b.guest_id) if b.guest_id else None
        phone = b.for_phone or (guest.phone if guest and guest.phone_verified else None)
        affected.append(Affected(reference=b.reference, name=b.for_name or (guest.name if guest else None), phone=phone,
                                 listing=(listing.title or {}).get("en") or listing.id, check_in=str(b.start_date)).model_dump())
    db.commit()
    return {"offline": offline, "guests": affected}


@router.get("/admin/verified", response_model=list[QueueItem])
def verified_hosts(db: Session = Depends(get_db), admin: User = Depends(require_admin)):
    rows = db.scalars(select(Verification).where(Verification.status == "verified").order_by(Verification.verified_at.desc()).limit(MAX_ROWS)).all()
    return [_item(db, row) for row in rows]
