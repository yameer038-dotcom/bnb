"""Serve SYRIAbnb to phones on the same Wi-Fi (the Android app in mobile/ opens it from here).

    python tools/lan_server.py              start (port 8000)
    python tools/lan_server.py --fresh      start with a new, empty copy of the example data
    python tools/lan_server.py --port 8010

What it does
- One server for everything: the backend answers /api and serves the built website (frontend/dist), so a phone only
  needs one address.
- It uses its own data folder, ~/bnb-lan-data (database, uploaded photos, ID photos), never backend/bnb.db. The first
  start fills it with the example places, cars, drivers, guides, events and the demo accounts
  (guest@demo.test and host@demo.test with password demo12345; admin@demo.test gets its own password, printed in the window).
- AI search and the assistant work when backend/.env holds a Gemini key (it is read from there, as always).
- Messages (codes, alerts) only go to this window's log: nothing is sent.

Safety: the server listens on every address of this laptop, so **anyone on the same Wi-Fi can open it** and can sign in
with the demo accounts. Use it on a network you trust (your home), not on a public or shared one. Close the window to stop it.
"""
import argparse
import os
import shutil
import socket
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
BACKEND = ROOT / "backend"
FRONTEND = ROOT / "frontend"
DATA = Path.home() / "bnb-lan-data"


def lan_addresses() -> list[str]:
    """This laptop's addresses on the local network (not 127.0.0.1)."""
    found = []
    try:  # the address used to reach the internet is the Wi-Fi one
        with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as probe:
            probe.connect(("10.255.255.255", 1))
            found.append(probe.getsockname()[0])
    except OSError:
        pass
    try:
        for info in socket.getaddrinfo(socket.gethostname(), None, socket.AF_INET):
            address = info[4][0]
            if address not in found and not address.startswith(("127.", "169.254.")):
                found.append(address)
    except OSError:
        pass
    return [a for a in found if not a.startswith("127.")]


def secure_admin(file: Path) -> str:
    """Anyone on the Wi-Fi can reach this server, so the admin account gets its own password (made once, kept in
    a file next to the data) instead of the published demo one. Returns the password."""
    import secrets

    if file.is_file():
        return file.read_text(encoding="utf-8").strip()
    from app.auth import hash_password
    from app.db import SessionLocal
    from app.models import User

    password = secrets.token_urlsafe(9)
    with SessionLocal() as db:
        admin = db.query(User).filter(User.email == "admin@demo.test").one_or_none()
        if admin is not None:
            admin.password_hash = hash_password(password)
            db.commit()
    file.write_text(password, encoding="utf-8")
    return password


def ensure_built() -> None:
    if (FRONTEND / "dist" / "index.html").is_file():
        return
    print("Building the website once (npm run build) ...", flush=True)
    npm = shutil.which("npm") or shutil.which("npm.cmd")
    if not npm:
        sys.exit("The website is not built and npm was not found. Run:  cd frontend && npm run build")
    subprocess.run([npm, "run", "build"], cwd=FRONTEND, check=True)


def main() -> None:
    parser = argparse.ArgumentParser(description="Serve SYRIAbnb to phones on the same Wi-Fi")
    parser.add_argument("--port", type=int, default=8000)
    parser.add_argument("--fresh", action="store_true", help="throw the LAN data away and start again from the examples")
    args = parser.parse_args()

    if args.fresh and DATA.exists():
        shutil.rmtree(DATA)
    first_time = not (DATA / "bnb.db").exists()
    DATA.mkdir(parents=True, exist_ok=True)
    ensure_built()

    os.environ.update({
        "DATABASE_URL": f"sqlite:///{(DATA / 'bnb.db').as_posix()}",
        "UPLOADS_DIR": str(DATA / "uploads"),
        "PRIVATE_DIR": str(DATA / "private"),
        "FRONTEND_DIST": str(FRONTEND / "dist"),
        "NOTIFY_BACKEND": "log",
        "API_DOCS": "off",
    })
    env_file = BACKEND / ".env"  # the Gemini key etc. (never printed)
    if env_file.exists():
        for line in env_file.read_text(encoding="utf-8").splitlines():
            line = line.strip()
            if line and not line.startswith("#") and "=" in line:
                key, _, value = line.partition("=")
                key = key.removeprefix("export ").strip()
                if not os.environ.get(key):  # a variable set but empty does not hide the file's value
                    os.environ[key] = value.strip().strip('"').strip("'")
    for name in ("APP_ENV", "SECURE_COOKIES"):  # plain http on the local network
        os.environ.pop(name, None)

    os.chdir(BACKEND)
    sys.path.insert(0, str(BACKEND))
    if first_time:
        print("First start: adding the example data and the demo accounts ...", flush=True)
        from app import demo_accounts

        demo_accounts.main()
    admin_password = secure_admin(DATA / "admin-password.txt")

    from app import gemini

    print()
    print("SYRIAbnb is running for your local network.")
    addresses = lan_addresses()
    for address in addresses:
        print(f"  On the phone, enter this address in the app:   {address}:{args.port}")
    if not addresses:
        print("  No local network address found. Is this laptop connected to Wi-Fi?")
    print(f"  Admin sign-in (kept private to this laptop): admin@demo.test / {admin_password}")
    print("  The guest and host demo accounts keep the password demo12345.")
    if addresses:
        try:
            import qrcode  # optional: pip install qrcode
            qr = qrcode.QRCode(border=1)
            qr.add_data(f"http://{addresses[0]}:{args.port}/")
            print("  iPhone / any phone: point the camera at this code to open the site in the browser:")
            qr.make()
            if os.name == "nt":
                os.system("")  # lets the Windows console show colours
            white, black, end = "\x1b[47m  \x1b[0m", "\x1b[40m  \x1b[0m", ""
            for row in qr.get_matrix():
                print("  " + "".join(black if cell else white for cell in row))
        except ImportError:
            print("  (Install the 'qrcode' package to also get a QR code here.)")
    print(f"  On this laptop:                                http://localhost:{args.port}")
    print(f"  AI search:  {'ON (Gemini key found in backend/.env)' if gemini.provider() else 'OFF (no key: the free search rules are used)'}")
    print(f"  Data folder: {DATA}")
    print("  Windows may ask whether to allow Python on the network: choose Allow (private networks).")
    print("  Anyone on this Wi-Fi can open it: use a network you trust. Press Ctrl+C to stop.")
    print(flush=True)

    import uvicorn

    uvicorn.run("app.main:app", host="0.0.0.0", port=args.port, log_level="info")


if __name__ == "__main__":
    main()
