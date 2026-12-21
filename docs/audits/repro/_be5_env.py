"""Shared set-up for the BE5 repro scripts: a temporary database, no real data, no AI, no network.

Run from anywhere:  <venv python> docs/audits/repro/BE5-xx.py  (needs the backend packages).
Each script prints PASS only when the bug is fixed and exits with an AssertionError while it is not.
"""
import os
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[3]
_folder = tempfile.mkdtemp(prefix="be5_")
os.environ["DATABASE_URL"] = f"sqlite:///{Path(_folder, 'repro.db').as_posix()}"
os.environ["UPLOADS_DIR"] = str(Path(_folder, "uploads"))
os.environ["PRIVATE_DIR"] = str(Path(_folder, "private"))
os.environ["BNB_SKIP_DOTENV"] = "1"
for name in ("GEMINI_API_KEY", "ANTHROPIC_API_KEY", "ANTHROPIC_AUTH_TOKEN", "AI_PROVIDER", "GEMINI_MODEL"):
    os.environ.pop(name, None)
sys.path.insert(0, str(ROOT / "backend"))
sys.path.insert(0, str(Path(__file__).resolve().parent))  # for `import _be5_env` from sibling scripts

import logging  # noqa: E402

logging.getLogger("notify").setLevel(logging.ERROR)  # the log backend prints every message it "sends"; keep the output short


def make_client(raise_errors=False):
    """A TestClient on a fresh, seeded temporary database (500s come back as responses unless raise_errors)."""
    from fastapi.testclient import TestClient

    from app import ratelimit
    from app.db import Base, engine
    from app.main import app

    ratelimit.reset()
    Base.metadata.drop_all(engine)
    return TestClient(app, raise_server_exceptions=raise_errors)
