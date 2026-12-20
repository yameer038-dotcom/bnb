"""Start SYRIAbnb for end-to-end tests (the app-tester agent and `npm run e2e`).

Everything is throw-away and safe:
- a fresh database, photo folders and ID-photo folder in a new temporary folder (never backend/bnb.db);
- the demo accounts (guest@demo.test, host@demo.test, admin@demo.test, applicant@demo.test; password demo12345)
  and the example places, cars, drivers, guides and events;
- no AI: backend/.env is not read, AI keys are removed, and the assistant and smart search are off, so a test
  never spends money or a quota;
- messages only go to the server log (NOTIFY_BACKEND=log);
- the built frontend (frontend/dist, run `npm run build` first) is served by the backend on one port, so the
  sign-in cookie works exactly as on a real server.

Usage: python tools/test_server.py            (port 8010, or TEST_PORT)
"""
import os
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
BACKEND = ROOT / "backend"
PORT = int(os.environ.get("TEST_PORT", "8010"))


def main() -> None:
    folder = Path(tempfile.mkdtemp(prefix="bnb-e2e-"))
    os.environ.update({
        "DATABASE_URL": f"sqlite:///{(folder / 'e2e.db').as_posix()}",
        "UPLOADS_DIR": str(folder / "uploads"),
        "PRIVATE_DIR": str(folder / "private"),
        "FRONTEND_DIST": str(ROOT / "frontend" / "dist"),
        "BNB_SKIP_DOTENV": "1",
        "NOTIFY_BACKEND": "log",
        "AI_PROVIDER": "gemini",  # with no Gemini key this means: no AI at all (not even a Claude login on disk)
        "ASSISTANT": "off",
        "AI_SEARCH": "off",
        "API_DOCS": "on",
    })
    for name in ("GEMINI_API_KEY", "ANTHROPIC_API_KEY", "ANTHROPIC_AUTH_TOKEN", "APP_ENV", "SECURE_COOKIES"):
        os.environ.pop(name, None)
    if not (ROOT / "frontend" / "dist" / "index.html").is_file():
        sys.exit("Build the frontend first: cd frontend && npm run build")

    os.chdir(BACKEND)
    sys.path.insert(0, str(BACKEND))
    from app import demo_accounts  # imported only now: the app reads the settings above when it is imported

    demo_accounts.main()
    print(f"Test data in {folder}", flush=True)

    import uvicorn

    uvicorn.run("app.main:app", host="127.0.0.1", port=PORT, log_level="warning")


if __name__ == "__main__":
    main()
