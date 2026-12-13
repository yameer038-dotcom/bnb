import os
import tempfile
from pathlib import Path

import pytest

# Must be set before the app is imported, so tests never touch the real database.
_folder = tempfile.TemporaryDirectory()
os.environ["DATABASE_URL"] = f"sqlite:///{Path(_folder.name, 'test.db').as_posix()}"
os.environ["UPLOADS_DIR"] = str(Path(_folder.name, "uploads"))


@pytest.fixture
def client():
    """A client on a freshly created and seeded database."""
    from fastapi.testclient import TestClient

    from app.db import Base, engine
    from app.main import app

    Base.metadata.drop_all(engine)
    with TestClient(app) as test_client:
        yield test_client
    # Windows cannot delete the temporary file while a connection is open.
    engine.dispose()
