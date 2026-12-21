"""BE5-11: the dated list endpoints do not apply the furthest-date rule that the quotes apply:
GET /api/guides?day=9999-12-31 gives a 500, and GET /api/cars lists priced cars for dates the quote then refuses."""
from _be5_env import make_client

from datetime import timedelta  # noqa: E402

from app.clock import syria_today  # noqa: E402

with make_client() as client:
    guides = client.get("/api/guides", params={"day": "9999-12-31"})
    print("GET /api/guides?day=9999-12-31:", guides.status_code)
    far = syria_today() + timedelta(days=800)
    listed = client.get("/api/cars", params={"city": "damascus", "start": str(far), "end": str(far + timedelta(days=3))})
    car = listed.json()[0] if listed.status_code == 200 and listed.json() else None
    quote = client.post("/api/cars/quote", json={"car_id": car["id"], "start": str(far), "end": str(far + timedelta(days=3))}) if car else None
    print("GET /api/cars for", far, "->", listed.status_code, "cars with a total" if car else "", "| quote for the first one ->",
          quote.status_code if quote else None, quote.json() if quote else "")
    assert guides.status_code < 500
    assert car is None or quote.status_code == 200, "the list shows a priced car that the quote refuses (too_far_ahead)"
    print("PASS")
