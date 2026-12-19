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



def production() -> bool:
    """APP_ENV=production on the live site: no example data, no demo accounts, secure cookies required."""
    return os.environ.get("APP_ENV", "").lower() == "production"


def refuse_in_production(what: str) -> None:
    """For scripts that make example data or accounts with a published password (OPS-02)."""
    if production():
        raise SystemExit(f"Refusing to {what}: APP_ENV=production. This script is for development and the demo only.")


load_env_file()
