"""Write the data for the view-only demo website (no server needed).

    python tools/build_demo_data.py frontend/public/demo-data

Builds a throwaway database with the example places, the 100 demo places and the
example cars, and writes what the public API returns for them: listing details only,
no accounts.
"""

import json
import os
import sys
import tempfile
from pathlib import Path

out = Path(sys.argv[1]).resolve()
backend = Path(__file__).resolve().parent.parent / "backend"
folder = tempfile.mkdtemp()
os.environ["DATABASE_URL"] = f"sqlite:///{Path(folder, 'demo.db').as_posix()}"
os.environ["UPLOADS_DIR"] = str(Path(folder, "uploads"))
os.environ["PRIVATE_DIR"] = str(Path(folder, "private"))  # never the real private files
os.environ["AI_SEARCH"] = "off"
os.environ["ASSISTANT"] = "off"
sys.path.insert(0, str(backend))

from fastapi.testclient import TestClient  # noqa: E402

from app.data import CITIES, TYPES  # noqa: E402
from app.db import SessionLocal, engine, init_db  # noqa: E402
from app.demo_places import make_demo_places  # noqa: E402
from app.main import app  # noqa: E402
from app.models import Place  # noqa: E402

init_db()
with SessionLocal() as db:
    start = db.query(Place).count()
    for i, place in enumerate(make_demo_places()):
        db.add(Place(position=start + i, **place))
    db.commit()

with TestClient(app) as client:
    places = client.get("/api/places").json()
    meta = client.get("/api/meta").json()
    cars = client.get("/api/cars").json()
    services = client.get("/api/services").json()
    drivers = client.get("/api/transport").json()
    guides = client.get("/api/guides").json()
    events = client.get("/api/events").json()
    restaurants = client.get("/api/restaurants").json()
engine.dispose()

# Search words for each city and type, so the demo understands typed searches.
meta["aliases"] = {
    "cities": {key: row["aliases"] for key, row in CITIES.items()},
    "types": {key: row["aliases"] for key, row in TYPES.items()},
}
out.mkdir(parents=True, exist_ok=True)
(out / "places.json").write_text(json.dumps(places, ensure_ascii=False), encoding="utf-8")
(out / "meta.json").write_text(json.dumps(meta, ensure_ascii=False), encoding="utf-8")
(out / "cars.json").write_text(json.dumps(cars, ensure_ascii=False), encoding="utf-8")
(out / "services.json").write_text(json.dumps(services, ensure_ascii=False), encoding="utf-8")
(out / "transport.json").write_text(json.dumps(drivers, ensure_ascii=False), encoding="utf-8")
(out / "guides.json").write_text(json.dumps(guides, ensure_ascii=False), encoding="utf-8")
(out / "events.json").write_text(json.dumps(events, ensure_ascii=False), encoding="utf-8")
(out / "restaurants.json").write_text(json.dumps(restaurants, ensure_ascii=False), encoding="utf-8")
print(f"wrote {len(places)} places, {len(cars)} cars, {len(drivers)} drivers and {len(guides)} guides to {out}")
