"""BE4-03: email goes out over STARTTLS that does not check the server's certificate.

notify._send_email calls server.starttls() with no context. In Python's smtplib that means ssl._create_stdlib_context(), an
UNVERIFIED context (verify_mode CERT_NONE, check_hostname False): anybody who can sit between the app and the mail server can present
any certificate, read the SMTP user and password, and read every email (sign-in codes, password-reset codes, booking alerts).

The script runs the real smtplib.starttls against a stub connection and records the TLS context smtplib asks for.
Exit 0 = the certificate and host name are checked, exit 1 = not checked."""
import logging, os, smtplib, ssl, sys
from _be4_env import make_client
from app.features import notify

logging.disable(logging.CRITICAL)
os.environ.update(NOTIFY_BACKEND="live", SMTP_HOST="smtp.example.invalid", SMTP_FROM="hello@syriabnb.invalid", SMTP_USER="u", SMTP_PASSWORD="secret")
seen = {}


class StubSMTP(smtplib.SMTP):
    def connect(self, host="localhost", port=0, source_address=None):
        self._host, self.sock = host, object()
        return 220, b"hi"

    def ehlo(self, name=""):
        self.ehlo_resp, self.esmtp_features = b"ok", {"starttls": ""}
        return 250, b"ok"

    def docmd(self, cmd, args=""):
        return (221, b"bye") if cmd.upper() == "QUIT" else (220, b"ready to start TLS")

    def login(self, *a, **k):
        seen["login_sent_after_tls"] = "verify_mode" in seen

    def send_message(self, *a, **k):
        return {}

    def quit(self):
        return 221, b"bye"

    def close(self):
        pass


def fake_wrap_socket(self, sock, *a, **k):
    seen["verify_mode"], seen["check_hostname"] = self.verify_mode, self.check_hostname
    return sock


smtplib.SMTP = StubSMTP
ssl.SSLContext.wrap_socket = fake_wrap_socket
notify._send_email("guest@example.com", "Your code is 123456")
print("TLS context used for the mail server: verify_mode =", seen["verify_mode"].name, "| check_hostname =", seen["check_hostname"])
sys.exit(0 if seen["verify_mode"] == ssl.CERT_REQUIRED and seen["check_hostname"] else 1)
