"""Helper of FE4-07.mjs: what the real server code answers for dates the static demo accepts. Prints one JSON object."""
import json, sys
from datetime import timedelta
from pathlib import Path
sys.path.insert(0, str(Path(__file__).parent))
from _fe4_server import ROOT  # noqa: F401  (sets the temp database before app is imported)
from fastapi import HTTPException
from app.clock import syria_today
from app.booking_rules import refuse_too_far
from app.main import refuse_unreasonable_dates
from app.features.services.trips import plan_trip

today = syria_today()


def code(call):
    try:
        call()
        return "accepted"
    except HTTPException as e:
        return e.detail

out = {
    "stay_120_nights": code(lambda: refuse_unreasonable_dates(today + timedelta(days=10), today + timedelta(days=130))),
    "start_800_days_ahead": code(lambda: refuse_too_far(today + timedelta(days=800))),
    "trip_plan_40_nights": code(lambda: plan_trip(None, "damascus", today + timedelta(days=10), today + timedelta(days=50))),
}
print(json.dumps(out))
