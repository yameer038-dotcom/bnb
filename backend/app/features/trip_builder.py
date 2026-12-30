"""The trip builder: a whole trip written in plain words, turned into ordered steps.

"Tartus, a chalet for 2 days, then a car to Aleppo, an old house there for 3 days,
then a car to Damascus airport" becomes legs:
  stay tartus 2 nights (chalet) -> ride tartus to aleppo -> stay aleppo 3 nights (house)
  -> ride aleppo to airport_damascus
Any number of cities. The browser works out each leg's dates from the start date and
shows the choices for one leg at a time (frontend/src/tripSchedule.js); every price
and booking still goes through each service's own quote.

POST /api/trip-builder/parse reads the words with the AI (Gemini or Claude). The
assistant's plan_trip tool uses the same legs (LEG_SCHEMA, clean_legs).
"""

import logging
from datetime import date

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field

from ..auth import optional_user
from ..clock import syria_today
from ..models import User
from ..ratelimit import allow, require
from ..data import CITIES, TYPES

log = logging.getLogger(__name__)
router = APIRouter(prefix="/api/trip-builder", tags=["trip builder"])

AIRPORTS = ["airport_damascus", "airport_aleppo", "airport_latakia"]
POINTS = list(CITIES) + AIRPORTS
MAX_LEGS = 40
KINDS = ["stay", "ride", "car", "guide", "event", "table"]
CUISINES = ["syrian", "grill", "seafood", "cafe", "sweets", "international"]  # the restaurants service's
EVENT_KINDS = ["music", "heritage", "food", "festival", "family", "sport", "art"]  # the events service's categories


def _maybe(schema: dict) -> dict:
    return {"anyOf": [schema, {"type": "null"}]}


LEG_SCHEMA = {
    "type": "object",
    "properties": {
        "kind": {"type": "string", "enum": KINDS,
                 "description": "stay: a place to sleep in a city. ride: a driver takes them from one place to another. "
                                "car: they rent a car to drive themselves (or with a driver) for some days. guide: a tourist guide for a day. "
                                "event: tickets for a concert, festival, food fair or show in a city. table: a restaurant reservation."},
        "city": _maybe({"type": "string", "enum": list(CITIES)}),
        "nights": _maybe({"type": "integer", "description": "stay: nights. '2 days' there means 2 nights."}),
        "stay_type": _maybe({"type": "string", "enum": list(TYPES)}),
        "from_place": _maybe({"type": "string", "enum": POINTS}),
        "to_place": _maybe({"type": "string", "enum": POINTS}),
        "days": _maybe({"type": "integer"}),
        "with_driver": _maybe({"type": "boolean"}),
        "length": _maybe({"type": "string", "enum": ["half", "full"]}),
        "category": _maybe({"type": "string", "enum": EVENT_KINDS}),
        "cuisine": _maybe({"type": "string", "enum": CUISINES}),
    },
    "required": ["kind", "city", "nights", "stay_type", "from_place", "to_place", "days", "with_driver", "length", "category", "cuisine"],
    "additionalProperties": False,
}

TRIP_SCHEMA = {
    "type": "object",
    "properties": {
        "start_date": _maybe({"type": "string", "format": "date"}),
        "travellers": _maybe({"type": "integer"}),
        "legs": {"type": "array", "items": LEG_SCHEMA},
    },
    "required": ["start_date", "travellers", "legs"],
    "additionalProperties": False,
}

RULES = """Turn a traveller's trip in Syria into ordered legs, in the order they happen.

- stay: a place to sleep in a city for some nights ("2 days in Tartus" = 2 nights). stay_type when they say it:
  chalet, house (an old or Arabic house, بيت عربي), farm (مزرعة), sea (by the sea). Default nights: 2.
- ride: "a car to take me to X", a taxi, a driver, a transfer, "وصلني". from_place is where they are (the city of the
  stay before, or an airport they arrive at); to_place is where they go. Airports: airport_damascus, airport_aleppo, airport_latakia.
  "Damascus airport" / "مطار دمشق" = airport_damascus. A trip that starts with "I land in Damascus" starts with a ride from airport_damascus.
- car: they rent a car to drive (or "a car with a driver for N days") in a city: city, days, with_driver.
- guide: a tourist guide in a city: city, length (half or full day).
- event: something to go to in a city (concert, festival, food fair, show, "فعالية", "حفلة"): city, category when they say it.
- table: dinner or lunch at a restaurant ("مطعم", "عشا", "reserve a table"): city, cuisine when they say it.
- Leave out anything not asked for. Don't add rides they didn't ask for.
- start_date only when they give one; work out relative dates ("next Friday", "الجمعة الجاية") from today's date.
- travellers when they say how many people.
- Understand Arabic dialects, Arabizi, English slang, French and German. Cities: Damascus (الشام, دمشق), Aleppo (حلب),
  Homs, Hama, Latakia (اللاذقية), Tartus (طرطوس), Palmyra (تدمر); nearby places map to the nearest of these."""


class Parse(BaseModel):
    message: str = Field(min_length=3, max_length=2000)


def _whole(value, default: int) -> int:
    try:
        return int(value) if value else default
    except (TypeError, ValueError, OverflowError):
        return default


def clean_legs(legs: list[dict]) -> list[dict]:
    """Keep only well-formed legs, with sensible numbers, and fill the ride ends that are clear from the order."""
    return clean_legs_with(legs, [])[0]


def clean_legs_with(legs: list[dict], keep: list) -> tuple[list[dict], list]:
    """clean_legs, with `keep` (one entry per given step) kept beside the steps that stay."""
    out, tags = [], []
    for index, given in enumerate((legs or [])[:MAX_LEGS]):
        # a list or an object where a word belongs is no word
        leg = {k: v if v is None or isinstance(v, (str, int, float)) else None for k, v in given.items()} if isinstance(given, dict) else {}
        before = len(out)
        kind = leg.get("kind")
        if kind == "stay" and leg.get("city") in CITIES:
            out.append({"kind": "stay", "city": leg["city"], "nights": max(1, min(_whole(leg.get("nights"), 2), 30)),
                        "stay_type": leg.get("stay_type") if leg.get("stay_type") in TYPES else None})
        elif kind == "ride":
            out.append({"kind": "ride", "from_place": leg.get("from_place") if leg.get("from_place") in POINTS else None,
                        "to_place": leg.get("to_place") if leg.get("to_place") in POINTS else None})
        elif kind == "car" and leg.get("city") in CITIES:
            out.append({"kind": "car", "city": leg["city"], "days": max(1, min(_whole(leg.get("days"), 1), 60)),
                        "with_driver": bool(leg.get("with_driver"))})
        elif kind == "guide" and leg.get("city") in CITIES:
            out.append({"kind": "guide", "city": leg["city"], "length": "half" if leg.get("length") == "half" else "full"})
        elif kind == "event" and leg.get("city") in CITIES:
            out.append({"kind": "event", "city": leg["city"], "category": leg.get("category") if leg.get("category") in EVENT_KINDS else None})
        elif kind == "table" and leg.get("city") in CITIES:
            out.append({"kind": "table", "city": leg["city"], "cuisine": leg.get("cuisine") if leg.get("cuisine") in CUISINES else None})
        if len(out) > before and kind in ("event", "table") and leg.get("days"):  # without a stay: any of these days
            out[-1]["days"] = max(1, min(_whole(leg.get("days"), 1), 14))
        if len(out) > before:
            tags.append(keep[index] if index < len(keep) else None)
    # A ride without a start begins where the trip is; without an end, it goes to the next stay.
    for i, leg in enumerate(out):
        if leg["kind"] != "ride":
            continue
        if not leg["from_place"]:
            before = [x for x in out[:i] if x["kind"] in ("stay", "car", "guide", "event", "table")]
            leg["from_place"] = before[-1]["city"] if before else None
        if not leg["to_place"]:
            after = [x for x in out[i + 1:] if x["kind"] == "stay"]
            leg["to_place"] = after[0]["city"] if after else None
    good = [n for n, leg in enumerate(out) if leg["kind"] != "ride" or (leg["from_place"] and leg["to_place"] and leg["from_place"] != leg["to_place"])]
    return [out[n] for n in good], [tags[n] for n in good]


def clean_trip(data: dict) -> dict:
    start = data.get("start_date")
    try:
        start = date.fromisoformat(start).isoformat() if start and date.fromisoformat(start) >= syria_today() else None
    except ValueError:
        start = None
    travellers = data.get("travellers")
    return {"start_date": start, "travellers": max(1, min(int(travellers), 30)) if travellers else None,
            "legs": clean_legs(data.get("legs") or [])}


def ask_model(text: str) -> dict:
    """Tests replace this."""
    from ..ai_json import ask_json

    today = syria_today()
    return ask_json(RULES, f"[Today is {today.isoformat()} ({today.strftime('%A')})]\n{text}", TRIP_SCHEMA)


PARSE_PER_IP_HOUR = 10
PARSE_PER_USER_DAY = 30
PARSE_ALL_DAY = 500  # everybody together: one script must not use up the AI allowance of the whole site (SEC-04)


@router.post("/parse")
def parse(body: Parse, user: User | None = Depends(optional_user)):
    from .medical_agents import is_medical  # here: the medical agents import this package

    if is_medical(body.message):  # health words are not sent to an AI service: the medical agents read them on this server
        raise HTTPException(422, "medical_request")
    require("trip_parse", user, per_ip=PARSE_PER_IP_HOUR)  # 429 too_many_requests
    require("trip_parse_day", user, per_user=PARSE_PER_USER_DAY, seconds=86400)
    if not allow("trip_parse_all", "all", PARSE_ALL_DAY, 86400):
        raise HTTPException(503, "ai_unavailable")  # the page offers to build the trip by hand
    try:
        trip = clean_trip(ask_model(body.message))
    except Exception as error:  # no AI, the network, a bad answer: the person builds the trip by hand
        log.warning("trip parse failed: %s", error)
        raise HTTPException(503, "ai_unavailable")
    if not trip["legs"]:
        raise HTTPException(422, "trip_not_understood")
    return trip
