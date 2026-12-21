"""BE3 static site: a web address with an encoded NUL (%00) makes Path.resolve() raise ValueError, so the page route
answers 500 (and logs a traceback) instead of the app page. Vulnerability scanners send %00 constantly.
Run: python docs/audits/repro/BE3-10.py   (fails today; passes when the answer is 200 or 404, never 500)."""
import os
import tempfile
from pathlib import Path

import _be3_env as env  # noqa: F401  (puts backend/ on the path)

folder = Path(tempfile.mkdtemp(prefix="be3_dist_"))
(folder / "index.html").write_text("<p>home</p>")
os.environ["FRONTEND_DIST"] = str(folder)

from fastapi import FastAPI  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402

from app.static_site import mount_frontend  # noqa: E402

app = FastAPI()
mount_frontend(app)
client = TestClient(app, raise_server_exceptions=False)
for path in ("/places", "/index.php%00.jpg", "/%00"):
    print(f"GET {path:20} -> {client.get(path).status_code}")
try:
    TestClient(app).get("/%00")
except Exception as error:
    print("exception:", type(error).__name__, error)
assert client.get("/%00").status_code != 500, "BUG: a NUL byte in the address crashes the page route"
