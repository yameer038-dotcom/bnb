"""Private settings from backend/.env (git ignores it), such as GEMINI_API_KEY.

Lines look like NAME=value. A setting already in the environment wins. Tests skip
the file (BNB_SKIP_DOTENV=1) so they never use a real key.
"""

import os
from pathlib import Path

ENV_FILE = Path(__file__).resolve().parent.parent / ".env"


def load_env_file(path: Path = ENV_FILE) -> None:
    if os.environ.get("BNB_SKIP_DOTENV") == "1" or not path.exists():
        return
    for line in path.read_text(encoding="utf-8").splitlines():
        line = line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        name, value = line.split("=", 1)
        os.environ.setdefault(name.strip(), value.strip().strip('"').strip("'"))


load_env_file()
