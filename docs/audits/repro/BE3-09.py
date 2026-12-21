"""BE3 text input: JSON may carry a lone surrogate ("\\ud800"), which Python's json reads without complaint but which
cannot be written as UTF-8. Anything that hashes it (password) or stores it (name, email) fails with an unhandled
UnicodeEncodeError: HTTP 500 and a traceback in the log, for any visitor, no account needed.
Run: python docs/audits/repro/BE3-09.py   (fails today; passes when every case answers 4xx)."""
import _be3_env as env

client = env.make_client()
from helpers import account  # noqa: E402

JSON = {"content-type": "application/json"}
cases = {
    "signup, password": b'{"email":"a@b.co","password":"\\ud800\\ud800\\ud800\\ud800","name":"A","role":"guest","accept_terms":true}',
    "signup, name": b'{"email":"b@b.co","password":"longenough","name":"\\ud800","role":"guest","accept_terms":true}',
    "signup, email": b'{"email":"c\\ud800@b.co","password":"longenough","name":"x","role":"guest","accept_terms":true}',
    "login, email": b'{"email":"c\\ud800@b.co","password":"longenough"}',
}
statuses = {}
for label, body in cases.items():
    statuses[label] = client.post("/api/auth/signup" if label.startswith("signup") else "/api/auth/login", content=body, headers=JSON).status_code
account(client, "host@example.com")
statuses["host: new listing name"] = client.post("/api/host/places", content=b'{"type":"farm","city":"hama","name":{"en":"\\ud800"}}', headers=JSON).status_code
for label, code in statuses.items():
    print(f"{label:26} -> {code}")
assert all(code < 500 for code in statuses.values()), "BUG: a lone surrogate in the JSON gives HTTP 500"
