"""BE2-10: search_stays keeps the first 12 places by list position and only then sorts by rating,
so a better-rated place further down the list is never offered."""
from _env import make_client, ROOT  # noqa
import json
from tests.test_assistant import reply, text, tool
from app.features import assistant
from app.db import SessionLocal
from app.models import Place
from sqlalchemy import select

from tests.helpers import account, live_place

with make_client() as client:
    account(client, 'h@example.com')
    for k in range(14):  # 8 examples + 14 = 22 live places; later ones are cheaper
        live_place(client, price=40 - k)
    with SessionLocal() as db:
        live = db.scalars(select(Place).where(Place.status == "live").order_by(Place.position)).all()
        print("live places:", len(live))
    # What the tool returns with no filters, and what an honest "best 12" would be.
    with SessionLocal() as db:
        got = assistant.tool_search(db, {}, "en")["places"]
        from app.filters import apply_list, apply_query
        everything = apply_list(list(db.scalars(apply_query(select(Place).where(Place.status == "live").order_by(Place.position), {}))), {})
        best = sorted(everything, key=lambda p: (-(getattr(p, "rating", None) or 0), p.price or 0))[:12]
    print("tool returned:", [p["id"] for p in got])
    print("best 12 by its own sort:", [p.id for p in best])
    assert {p["id"] for p in got} == {p.id for p in best}, "the top-rated places are cut before sorting"
    print("PASS")
