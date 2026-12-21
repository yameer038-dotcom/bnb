"""BE4-14: search_stays tells the model "nothing is free on those dates" when the real problem is the question.

tool_search runs a quote for every place and counts ANY HTTPException as "unavailable_for_dates": a missing check_out for an
overnight stay (bad_dates), a date in the past (past_date), a stay over 90 nights or more than two years ahead are all reported
as {"found": 0, "unavailable_for_dates": N}. price_quote and propose_booking return the error code, so the model can fix the
dates; search_stays gives it no way to tell, so it answers "nothing is available" (the system prompt tells it to trust tools).

Exit 0 = the result carries the reason (an "error" or "problem" key) so the model can correct itself, exit 1 = it does not."""
import logging, sys
from datetime import timedelta
from _be4_env import make_client
from app.clock import syria_today
from app.db import SessionLocal
from app.features import assistant

logging.disable(logging.CRITICAL)
base = dict(city="damascus", type=None, guests=2, max_price_usd=None, min_bedrooms=None, amenities=[], families_only=False,
            power_all_day=False, day_use=False, kind="night")
soon = syria_today() + timedelta(days=20)
cases = {
    "from next Friday (no check_out)": dict(check_in=str(soon), check_out=None),
    "check_in in the past (wrong year)": dict(check_in=str(syria_today() - timedelta(days=400)), check_out=str(syria_today() - timedelta(days=398))),
    "valid dates (for comparison)": dict(check_in=str(soon), check_out=str(soon + timedelta(days=2))),
}
bad = 0
with make_client():
    with SessionLocal() as db:
        for label, extra in cases.items():
            out = assistant.run_tool(db, "search_stays", {**base, **extra}, "en", assistant._new_state())
            summary = {k: v for k, v in out.items() if k != "places"}
            print(f"{label:38} -> {summary}  places returned: {len(out.get('places', []))}")
            if label != "valid dates (for comparison)" and not any(k in out for k in ("error", "problem")):
                bad += 1
sys.exit(1 if bad else 0)
