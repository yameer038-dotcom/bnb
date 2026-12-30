"""What guests say about a home, and the admin's list of suspicious reviews.

The summary is worked out by rules (app/review_topics.py): which topics guests praise or complain
about, in how many reviews. With AI_REVIEWS=1 (off by default) a model may word each line; it gets only
the topic names, never review text, and a line that says anything else than its topic is thrown away.

The flags are hints for a person: nothing is hidden or removed.
"""

import json
import logging
import os
import re
from collections import defaultdict
from datetime import timedelta

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.orm import Session

from .. import gemini
from ..ai_json import ask_json
from ..ai_search import has_credentials
from ..auth import require_admin
from ..db import get_db
from ..limits import MAX_ROWS
from ..models import BookingRecord, Place, User
from ..ratelimit import allow
from ..review_topics import mentions, normalize, summarize
from .messages import UtcDatetime
from .reviews import Review

log = logging.getLogger("review_summaries")

router = APIRouter(prefix="/api")

MIN_REVIEWS = 5
LOW_STARS = 2
AI_PER_MINUTE = 5  # the free AI allowance is shared with the assistant and the search


class Item(BaseModel):
    topic: str
    count: int
    text: str | None = None  # the AI's wording; None: the app's own words for the topic


class Summary(BaseModel):
    based_on: int
    enough: bool
    low_ratings: int  # reviews with 2 stars or fewer: unhappy guests show even when no topic was recognised
    praise: list[Item]
    complaints: list[Item]


# The optional AI wording

_cache: dict[tuple, dict[str, str]] = {}
CACHE_SIZE = 500
LANGUAGES = {"en": "English", "ar": "Syrian Arabic", "fr": "French", "de": "German"}
SYSTEM = (
    "You word the lines of a short 'what guests say' box on a holiday home page. For each id "
    "(praise:topic or complaint:topic) write one plain phrase of at most 6 words in {language} about that "
    "topic only: positive for praise, negative for complaint, using the topic's usual word. Add no other "
    "topic, detail, number or advice."
)
SCHEMA = {
    "type": "object",
    "properties": {"items": {"type": "array", "items": {
        "type": "object", "properties": {"id": {"type": "string"}, "text": {"type": "string"}}, "required": ["id", "text"],
        "additionalProperties": False}}},
    "required": ["items"],
    "additionalProperties": False,
}


def _faithful(key: str, text: str, lang: str) -> bool:
    """The phrase says its own topic, the same way, and nothing else the rules know."""
    kind, topic = key.split(":")
    if not text or len(text) > 60 or len(text.split()) > 6 or re.search(r"\d", text):
        return False
    return mentions(text, None, lang) == {(topic, kind)}


def wording(keys: list[str], lang: str) -> dict[str, str]:
    if os.environ.get("AI_REVIEWS") != "1" or not keys or not has_credentials():
        return {}
    cache_key = (lang, *sorted(keys))
    if cache_key in _cache:
        return _cache[cache_key]
    if gemini.cooling_down() or not allow("ai_reviews", "all", AI_PER_MINUTE, 60):
        return {}
    try:
        answer = ask_json(SYSTEM.format(language=LANGUAGES[lang]), json.dumps(sorted(keys)), SCHEMA, max_tokens=1000)
        texts = {item["id"]: item["text"].strip() for item in answer["items"]}
    except Exception:
        log.warning("review wording failed; using the rules only", exc_info=True)
        gemini.note_failure()
        return {}
    good = {key: text for key, text in texts.items() if key in keys and _faithful(key, text, lang)}
    if len(_cache) >= CACHE_SIZE:
        _cache.clear()
    _cache[cache_key] = good
    return good


@router.get("/places/{place_id}/review-summary", response_model=Summary)
def review_summary(place_id: str, lang: str = "en", db: Session = Depends(get_db)):
    place = db.get(Place, place_id)
    if place is None or place.status != "live":
        raise HTTPException(404, "place_not_found")
    rows = db.execute(select(Review.text, Review.stars).where(Review.place_id == place_id)
                      .order_by(Review.created_at.desc(), Review.id.desc()).limit(MAX_ROWS)).all()
    enough = len(rows) >= MIN_REVIEWS
    praise, complaints = summarize([(text, stars) for text, stars in rows]) if enough else ([], [])
    keys = [f"praise:{t}" for t, _ in praise] + [f"complaint:{t}" for t, _ in complaints]
    words = wording(keys, lang if lang in LANGUAGES else "en")
    return Summary(
        based_on=len(rows), enough=enough,
        low_ratings=sum(stars <= LOW_STARS for _, stars in rows) if enough else 0,
        praise=[Item(topic=t, count=n, text=words.get(f"praise:{t}")) for t, n in praise],
        complaints=[Item(topic=t, count=n, text=words.get(f"complaint:{t}")) for t, n in complaints],
    )


# Suspicious reviews, for the admin

COPY_MIN = 25  # letters: shorter texts ("Great stay!") are written by many honest people
BURST = 3  # this many reviews of one home within BURST_WINDOW
BURST_WINDOW = timedelta(hours=24)
SCAN = 5000  # newest reviews looked at


class Reason(BaseModel):
    code: str  # same_text, burst or owner_link
    detail: str  # number of homes, number of reviews, or how the reviewer is linked (account, email, phone, swap)


class Flag(BaseModel):
    review_id: int
    place_id: str
    place_name: dict[str, str]
    stars: int
    text: str
    guest_email: str | None
    created_at: UtcDatetime
    reasons: list[Reason]


def _mailbox(email: str) -> str:
    """The inbox an address delivers to: "+anything" is dropped, and Gmail ignores dots."""
    local, _, domain = email.lower().partition("@")
    local = local.split("+")[0]
    if domain in ("gmail.com", "googlemail.com"):
        local, domain = local.replace(".", ""), "gmail.com"
    return f"{local}@{domain}"


def _links(review: Review, guest: User, owner: User, booked_for: str | None, reviewed: set) -> list[str]:
    if guest.id == owner.id:
        return ["account"]
    links = []
    if _mailbox(guest.email) == _mailbox(owner.email):
        links.append("email")
    if owner.phone and owner.phone in (guest.phone, booked_for):
        links.append("phone")
    if (owner.id, guest.id) in reviewed:  # this home's owner has also reviewed the guest's home
        links.append("swap")
    return links


def find_flags(db: Session) -> list[Flag]:
    rows = db.execute(
        select(Review, Place, User, BookingRecord.for_phone)
        .join(Place, Review.place_id == Place.id)
        .outerjoin(User, Review.guest_id == User.id)
        .outerjoin(BookingRecord, Review.booking_reference == BookingRecord.reference)
        .order_by(Review.created_at.desc(), Review.id.desc())
        .limit(SCAN)
    ).all()
    owner_ids = {place.owner_id for _, place, _, _ in rows if place.owner_id}
    owners = {u.id: u for u in db.scalars(select(User).where(User.id.in_(owner_ids)))}
    reviewed = {(review.guest_id, place.owner_id) for review, place, _, _ in rows}
    reasons: dict[int, list[Reason]] = defaultdict(list)

    copies: dict[str, list] = defaultdict(list)
    by_place: dict[str, list] = defaultdict(list)
    for review, place, guest, booked_for in rows:
        text = " ".join(re.findall(r"\w+", normalize(review.text)))
        if len(text) >= COPY_MIN:
            copies[text].append(review)
        by_place[place.id].append(review)
        owner = owners.get(place.owner_id)
        if owner and guest:
            reasons[review.id] += [Reason(code="owner_link", detail=link)
                                   for link in _links(review, guest, owner, booked_for, reviewed)]
    for same in copies.values():
        homes = len({r.place_id for r in same})
        if homes > 1:
            for review in same:
                reasons[review.id].append(Reason(code="same_text", detail=str(homes)))
    for reviews in by_place.values():
        reviews.sort(key=lambda r: r.created_at)
        burst: dict[int, int] = {}
        start = 0
        for end, review in enumerate(reviews):
            while review.created_at - reviews[start].created_at > BURST_WINDOW:
                start += 1
            size = end - start + 1
            if size >= BURST:
                for member in reviews[start:end + 1]:
                    burst[member.id] = max(size, burst.get(member.id, 0))
        for review_id, size in burst.items():
            reasons[review_id].append(Reason(code="burst", detail=str(size)))

    return [
        Flag(review_id=review.id, place_id=place.id, place_name=place.name, stars=review.stars, text=review.text,
             guest_email=guest.email if guest else None, created_at=review.created_at, reasons=reasons[review.id])
        for review, place, guest, _ in rows if reasons.get(review.id)
    ][:MAX_ROWS]


@router.get("/admin/review-flags", response_model=list[Flag], dependencies=[Depends(require_admin)])
def review_flags(db: Session = Depends(get_db)):
    return find_flags(db)
