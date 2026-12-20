"""Prints a QR code for the laptop server's address (the phone camera opens it). Usage: python tools/show_qr.py [port]"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import qrcode  # noqa: E402
from lan_server import lan_addresses  # noqa: E402

port = sys.argv[1] if len(sys.argv) > 1 else "8000"
addresses = lan_addresses()
if not addresses:
    sys.exit("No local network address found. Is this laptop connected to Wi-Fi?")
url = f"http://{addresses[0]}:{port}/"
qr = qrcode.QRCode(border=1)
qr.add_data(url)
qr.make()
if os.name == "nt":
    os.system("")
for row in qr.get_matrix():
    print("  " + "".join("\x1b[40m  \x1b[0m" if cell else "\x1b[47m  \x1b[0m" for cell in row))
print(f"\n  {url}\n")
