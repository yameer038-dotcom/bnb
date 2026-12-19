"""Shared set-up for the FE1 repros: a temporary database and temp folders, no AI, no dotenv."""
import os, sys, tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[3]
TMP = tempfile.mkdtemp(prefix="fe1_")
os.environ["DATABASE_URL"] = f"sqlite:///{Path(TMP, 'repro.db').as_posix()}"
os.environ["UPLOADS_DIR"] = str(Path(TMP, "uploads"))
os.environ["PRIVATE_DIR"] = str(Path(TMP, "private"))
os.environ["BNB_SKIP_DOTENV"] = "1"
for n in ("GEMINI_API_KEY", "AI_PROVIDER", "GEMINI_MODEL", "ANTHROPIC_API_KEY", "ANTHROPIC_AUTH_TOKEN"):
    os.environ.pop(n, None)
sys.path.insert(0, str(ROOT / "backend"))
sys.path.insert(0, str(ROOT / "backend"))


def make_client():
    from fastapi.testclient import TestClient
    from app.db import Base, engine
    from app.main import app
    Base.metadata.drop_all(engine)
    return TestClient(app)
