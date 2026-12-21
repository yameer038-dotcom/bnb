"""BE5-S1 (suspected, product call): a ride for TODAY at a time that has already gone is quoted (and can be booked):
only the date is compared; the time is stored and never checked."""
from _be5_env import make_client

from datetime import datetime  # noqa: E402

from app.clock import SYRIA, syria_today  # noqa: E402
from tests.helpers import account  # noqa: E402

with make_client() as client:
    now = datetime.now(SYRIA)
    if now.hour == 0 and now.minute < 5:
        print("it is within 5 minutes after midnight in Syria: run this again in a few minutes"); raise SystemExit(0)
    account(client, "guest@example.com", role="guest")
    ride = {"driver_id": "ride-ex-001", "date": str(syria_today()), "time": "00:00", "start": "airport_damascus", "end": "damascus"}
    quote = client.post("/api/transport/quote", json=ride)
    print(f"Syria time is {now:%H:%M}; a ride today at 00:00:", quote.status_code, quote.json())
    assert quote.status_code == 400, "a ride in the past is accepted"
    print("PASS")
