"""Set-up for the FE4 repros that ask the real server code a question: temp database and folders, no AI, no dotenv.
Never touches backend/bnb.db. Run with the backend's Python (C:/Users/yamee/OneDrive/Documents/GitHub/bnb/backend/.venv/Scripts/python.exe)."""
import os, sys, tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[3]
TMP = tempfile.mkdtemp(prefix="fe4_")
os.environ["DATABASE_URL"] = f"sqlite:///{Path(TMP, 'repro.db').as_posix()}"
os.environ["UPLOADS_DIR"] = str(Path(TMP, "uploads"))
os.environ["PRIVATE_DIR"] = str(Path(TMP, "private"))
os.environ["BNB_SKIP_DOTENV"] = "1"
for n in ("GEMINI_API_KEY", "AI_PROVIDER", "GEMINI_MODEL", "ANTHROPIC_API_KEY", "ANTHROPIC_AUTH_TOKEN"):
    os.environ.pop(n, None)
sys.path.insert(0, str(ROOT / "backend"))
