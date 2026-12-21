"""BE3 settings: backend/.env is read as plain UTF-8, so a file saved by Windows PowerShell / Notepad "with BOM"
loses its FIRST setting (its name becomes '\\ufeffNAME'), and `export NAME=value` or `NAME=value # note` lines
get a wrong name or value.  The first line of an .env is usually the most important one (APP_ENV, a key).
Run: python docs/audits/repro/BE3-17.py   (fails today; passes with encoding="utf-8-sig" and the lines parsed)."""
import os
import sys
import tempfile
from pathlib import Path

import _be3_env as env  # noqa: F401  (puts backend/ on the path)

from app import settings  # noqa: E402

folder = Path(tempfile.mkdtemp(prefix="be3_env_"))
file = folder / ".env"
# What `"APP_ENV=production" | Out-File .env -Encoding utf8` (Windows PowerShell 5.1) and Notepad "UTF-8 with BOM" write:
file.write_bytes("\ufeffBE3_FIRST=1\nBE3_SECOND=2\nexport BE3_THIRD=3\nBE3_FOURTH=4 # a note\n".encode("utf-8"))
for name in ("BE3_FIRST", "BE3_SECOND", "BE3_THIRD", "BE3_FOURTH"):
    os.environ.pop(name, None)
os.environ.pop("BNB_SKIP_DOTENV", None)
settings.load_env_file(file)
got = {n: os.environ.get(n) for n in ("BE3_FIRST", "BE3_SECOND", "BE3_THIRD", "BE3_FOURTH")}
print(got)
print("variables whose NAME is wrong:", [k for k in os.environ if k.startswith(("\ufeff", "export ")) or "BE3_" in k and k not in got])
assert got == {"BE3_FIRST": "1", "BE3_SECOND": "2", "BE3_THIRD": "3", "BE3_FOURTH": "4"}, "BUG: .env lines are lost or misread"
