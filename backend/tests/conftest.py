import os
import tempfile
from pathlib import Path

import pytest

# Must be set before the app is imported, so tests never touch the real database.
_folder = tempfile.TemporaryDirectory()
os.environ["DATABASE_URL"] = f"sqlite:///{Path(_folder.name, 'test.db').as_posix()}"
os.environ["UPLOADS_DIR"] = str(Path(_folder.name, "uploads"))
os.environ["PRIVATE_DIR"] = str(Path(_folder.name, "private"))
# Never use a real AI key from backend/.env in tests.
os.environ["BNB_SKIP_DOTENV"] = "1"
for _name in ("GEMINI_API_KEY", "AI_PROVIDER", "GEMINI_MODEL"):
    os.environ.pop(_name, None)


@pytest.fixture
def client():
    """A client on a freshly created and seeded database."""
    from fastapi.testclient import TestClient

    from app import ratelimit
    from app.db import Base, engine
    from app.main import app

    ratelimit.reset()

    Base.metadata.drop_all(engine)
    with TestClient(app) as test_client:
        yield test_client
    # Alerts to a real provider are handed over by short background threads: let them finish before the next test starts, or a late one
    # finds the next test's queued message and marks it sent (it failed on GitHub's slower machines now and then).
    from app.features import trust

    for sender in list(trust._senders):
        sender.join(timeout=15)
    # Windows cannot delete the temporary file while a connection is open.
    engine.dispose()


@pytest.fixture(autouse=True)
def _fresh_ai_memory():
    """A test that simulates an AI failure must not make the next test skip the AI."""
    from app import gemini

    gemini.reset_failure()
    yield
    gemini.reset_failure()
