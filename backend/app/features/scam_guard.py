"""The admin's safety queue: flagged messages and suspicious listings. Plain rules, and no automatic punishment.

Of the private messages the admin reads only the flagged ones, never the rest of a conversation. A listing the
admin has marked as reviewed comes back only when what was found about it changes.
"""

import hashlib
import json
from datetime import datetime, timedelta, timezone
from functools import lru_cache
from statistics import median

from fastapi import APIRouter, Depends, HTTPException, Response
from pydantic import BaseModel, Field
from sqlalchemy import DateTime, String, Text, select, update
from sqlalchemy.orm import Mapped, Session, mapped_column

from ..auth import require_admin
from ..db import Base, get_db
from ..limits import MAX_ROWS
from ..models import Place, User
from ..scam_rules import normalize
from ..storage import uploads_dir
from .messages import Conversation, Message, _utc
from .services.models import ServiceListing

LOW_PRICE = 0.4  # "far below": under 40% of the middle price of the others
MIN_OTHERS = 4  # fewer comparable listings say nothing about what is normal
MIN_TEXT = 60  # shorter descriptions repeat by chance
NEW_DAYS = 7
MANY = 5

router = APIRouter(prefix="/api/admin/safety", dependencies=[Depends(require_admin)])


class ListingReviewed(Base):
    """What an admin has already looked at on a listing."""

    __tablename__ = "scam_reviewed_listings"

    listing_id: Mapped[str] = mapped_column(String(64), primary_key=True)
    key: Mapped[str] = mapped_column(Text)
    reviewed_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))


def _now() -> datetime:
    return datetime.now(timezone.utc)


def _flagged(db: Session) -> list[dict]:
    rows = db.execute(
        select(Message, Conversation, Place, User)
        .join(Conversation, Message.conversation_id == Conversation.id)
        .join(Place, Conversation.place_id == Place.id)
        .join(User, Message.sender_id == User.id)
        .where(Message.scam_reasons.is_not(None), Message.scam_reviewed_at.is_(None))
        .order_by(Message.id.desc())
        .limit(MAX_ROWS)
    ).all()
    items: dict[int, dict] = {}  # newest conversation first
    for message, conversation, place, sender in rows:
        item = items.setdefault(conversation.id, {
            "conversation_id": conversation.id, "place_id": place.id, "place_name": place.name, "up_to": message.id, "messages": []})
        item["messages"].insert(0, {
            "id": message.id, "text": message.text, "reasons": message.scam_reasons.split(","),
            "from_role": "host" if sender.id == conversation.host_id else "guest", "sender_email": sender.email,
            "created_at": _utc(message.created_at)})
    return list(items.values())


@lru_cache(maxsize=20000)
def _file_hash(path: str) -> str:
    """Uploaded photos never change under their name, so one reading each is enough."""
    with open(path, "rb") as file:
        return hashlib.sha256(file.read()).hexdigest()


def _photo_hashes(names: list[str]) -> set[str]:
    folder = uploads_dir()
    found = set()
    for name in names or []:
        try:
            found.add(_file_hash(str(folder / name)))
        except OSError:  # an example picture or a missing file
            pass
    return found


def _texts(about: dict) -> set[str]:
    cleaned = (" ".join(normalize(str(text)).split()) for text in (about or {}).values())
    return {text for text in cleaned if len(text) >= MIN_TEXT}


def _everything(db: Session) -> list[dict]:
    """Homes and service listings in one shape."""
    homes = [{"id": p.id, "kind": "home", "name": p.name, "city": p.city, "group": ("home", p.city, p.type),
              "price": p.price, "status": p.status, "owner": p.owner_id, "about": p.about, "photos": p.photos}
             for p in db.scalars(select(Place))]
    services = [{"id": s.id, "kind": s.service, "name": s.title or {}, "city": s.city, "group": (s.service, s.city),
                 "price": s.price, "status": s.status, "owner": s.owner_id, "about": s.about, "photos": s.photos}
                for s in db.scalars(select(ServiceListing))]
    return homes + services


def _shared(live: list[dict], values) -> dict[str, set[str]]:
    """For each listing, the listings of OTHER owners that have one of the same values."""
    holders: dict[str, list[dict]] = {}
    for item in live:
        if item["owner"] is not None:  # the examples have no owner and share pictures on purpose
            for value in values(item):
                holders.setdefault(value, []).append(item)
    found: dict[str, set[str]] = {}
    for items in holders.values():
        if len({i["owner"] for i in items}) > 1:
            for item in items:
                found.setdefault(item["id"], set()).update(i["id"] for i in items if i["owner"] != item["owner"])
    return found


def _suspicious(db: Session) -> list[dict]:
    everything = _everything(db)
    live = [i for i in everything if i["status"] == "live"]
    prices: dict[tuple, list] = {}
    for item in live:
        if item["price"]:
            prices.setdefault(item["group"], []).append((item["id"], item["price"]))
    photos = _shared(live, lambda i: _photo_hashes(i["photos"]))
    texts = _shared(live, lambda i: _texts(i["about"]))

    since = _now() - timedelta(days=NEW_DAYS)
    owners = {u.id: u for u in db.scalars(select(User).where(User.id.in_({i["owner"] for i in live if i["owner"]})))}
    counts: dict[int, int] = {}
    for item in everything:
        if item["owner"] is not None and item["status"] != "suspended":
            counts[item["owner"]] = counts.get(item["owner"], 0) + 1

    out = []
    for item in live:
        owner = owners.get(item["owner"])
        if owner is None:
            continue
        reasons = []
        others = [price for other, price in prices.get(item["group"], []) if other != item["id"]]
        if item["price"] and len(others) >= MIN_OTHERS and item["price"] < LOW_PRICE * median(others):
            reasons.append({"code": "low_price", "price": item["price"], "median": round(median(others))})
        for code, found in (("same_photos", photos), ("same_text", texts)):
            if item["id"] in found:
                reasons.append({"code": code, "ids": sorted(found[item["id"]])[:10]})
        if counts.get(owner.id, 0) >= MANY and _utc(owner.created_at) > since:
            reasons.append({"code": "new_account", "count": counts[owner.id]})
        if not reasons:
            continue
        # The count and the middle price move by themselves; they must not bring a reviewed listing back.
        key = json.dumps([{k: v for k, v in r.items() if k not in ("count", "median")} for r in reasons], sort_keys=True)
        out.append({"id": item["id"], "kind": item["kind"], "name": item["name"], "city": item["city"], "price": item["price"],
                    "owner_email": owner.email, "reasons": reasons, "key": key})
    return out


@router.get("")
def queue(db: Session = Depends(get_db)):
    reviewed = dict(db.execute(select(ListingReviewed.listing_id, ListingReviewed.key)).all())
    listings = [item for item in _suspicious(db) if reviewed.get(item["id"]) != item["key"]]
    return {"conversations": _flagged(db), "listings": listings[:MAX_ROWS]}


class MessagesSeen(BaseModel):
    up_to: int  # the newest message the admin saw: a later one stays in the queue


@router.post("/conversations/{conversation_id}/reviewed", status_code=204)
def review_conversation(conversation_id: int, body: MessagesSeen, db: Session = Depends(get_db)):
    if db.get(Conversation, conversation_id) is None:
        raise HTTPException(404, "conversation_not_found")
    db.execute(update(Message).where(
        Message.conversation_id == conversation_id, Message.id <= body.up_to,
        Message.scam_reasons.is_not(None), Message.scam_reviewed_at.is_(None),
    ).values(scam_reviewed_at=_now()))
    db.commit()
    return Response(status_code=204)


class ListingSeen(BaseModel):
    key: str = Field(max_length=4000)


@router.post("/listings/{listing_id}/reviewed", status_code=204)
def review_listing(listing_id: str, body: ListingSeen, db: Session = Depends(get_db)):
    if db.get(Place, listing_id) is None and db.get(ServiceListing, listing_id) is None:
        raise HTTPException(404, "listing_not_found")
    row = db.get(ListingReviewed, listing_id) or ListingReviewed(listing_id=listing_id)
    row.key, row.reviewed_at = body.key, _now()
    db.add(row)
    db.commit()
    return Response(status_code=204)
