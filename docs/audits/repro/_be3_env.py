"""Shared set-up for the BE3 repros: a temporary database and temp folders, no AI, no dotenv, no network.
Run from anywhere:  python docs/audits/repro/BE3-xx.py  (needs the backend packages)."""
import os
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[3]
TMP = tempfile.mkdtemp(prefix="be3_")
os.environ["DATABASE_URL"] = f"sqlite:///{Path(TMP, 'repro.db').as_posix()}"
os.environ["UPLOADS_DIR"] = str(Path(TMP, "uploads"))
os.environ["PRIVATE_DIR"] = str(Path(TMP, "private"))
os.environ["BNB_SKIP_DOTENV"] = "1"
for _name in ("GEMINI_API_KEY", "AI_PROVIDER", "GEMINI_MODEL", "ANTHROPIC_API_KEY", "ANTHROPIC_AUTH_TOKEN"):
    os.environ.pop(_name, None)
sys.path.insert(0, str(ROOT / "backend"))
sys.path.insert(0, str(ROOT / "backend" / "tests"))


def make_client(raise_errors=False):
    """A TestClient on a fresh, empty temporary database (the example places are added at start-up)."""
    from fastapi.testclient import TestClient

    from app import ratelimit
    from app.db import Base, engine
    from app.main import app

    ratelimit.reset()
    Base.metadata.drop_all(engine)
    client = TestClient(app, raise_server_exceptions=raise_errors)
    client.__enter__()  # runs start-up: creates tables and the example places
    return client
