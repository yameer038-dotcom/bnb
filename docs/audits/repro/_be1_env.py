"""Shared set-up for the BE1 repro scripts: a temporary database, no real data, no AI, no network."""
import os
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[3]
_folder = tempfile.mkdtemp(prefix="be1_")
os.environ["DATABASE_URL"] = f"sqlite:///{Path(_folder, 'repro.db').as_posix()}"
os.environ["UPLOADS_DIR"] = str(Path(_folder, "uploads"))
os.environ["PRIVATE_DIR"] = str(Path(_folder, "private"))
os.environ["BNB_SKIP_DOTENV"] = "1"
for name in ("GEMINI_API_KEY", "ANTHROPIC_API_KEY", "ANTHROPIC_AUTH_TOKEN", "AI_PROVIDER"):
    os.environ.pop(name, None)
sys.path.insert(0, str(ROOT / "backend"))
sys.path.insert(0, str(ROOT / "backend" / "tests"))


def make_client():
    from fastapi.testclient import TestClient

    from app.db import Base, engine
    from app.main import app

    Base.metadata.drop_all(engine)
    return TestClient(app, raise_server_exceptions=False)
