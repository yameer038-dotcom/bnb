"""Sending messages: WhatsApp, SMS or email.

Every feature sends through `send`. Two modes, chosen by NOTIFY_BACKEND:

- `log` (the default, for development and tests): nothing leaves the server. The message goes to the
  server log and to `outbox`, which tests read.
- `live`: each channel uses its own provider, set up with environment variables:
    email     SMTP_HOST, SMTP_PORT (587), SMTP_USER, SMTP_PASSWORD, SMTP_FROM; SMTP_STARTTLS=0 turns STARTTLS off.
              Any email service that offers SMTP works (a mailbox, Brevo, Mailgun, Amazon SES...).
    whatsapp  WhatsApp Cloud API (Meta): WHATSAPP_TOKEN and WHATSAPP_PHONE_ID. Meta only lets a business start a
              conversation with an approved template: set WHATSAPP_TEMPLATE (and WHATSAPP_TEMPLATE_LANG, default
              "en"); a template with one body variable receives the whole message as that variable.
    sms       SMS_WEBHOOK_URL (and SMS_WEBHOOK_TOKEN): gets {"to": ..., "text": ...} as JSON and hands it to
              whatever SMS service is used. SMS has no built-in provider because the choice depends on the
              country and the contract.
  A channel without its settings raises NotConfigured. In live mode the log holds the channel, the
  recipient's last digits and the result, never the text (it can hold a code).

The live code was written against the providers' documentation and tested with fake providers; it has
not been run against a real account.
"""

import json
import logging
import os
import smtplib
import threading
import ssl
import urllib.request
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from email.message import EmailMessage

from sqlalchemy import DateTime, Integer, String, select
from sqlalchemy.orm import Mapped, Session, mapped_column

from ..db import Base

log = logging.getLogger("notify")

CHANNELS = ("whatsapp", "sms", "email")
TIMEOUT = 15  # seconds, for every provider call
GRAPH_VERSION = "v21.0"


class NotConfigured(RuntimeError):
    """The channel has no provider set up."""


@dataclass
class Message:
    channel: str
    to: str
    text: str


outbox: list[Message] = []


def backend() -> str:
    return os.environ.get("NOTIFY_BACKEND", "log").lower()


def _env(name: str) -> str:
    return os.environ.get(name, "").strip()


def configured_channels() -> list[str]:
    """The channels that have their settings, in live mode."""
    ready = []
    if _env("SMTP_HOST") and _env("SMTP_FROM"):
        ready.append("email")
    if _env("WHATSAPP_TOKEN") and _env("WHATSAPP_PHONE_ID"):
        ready.append("whatsapp")
    if _env("SMS_WEBHOOK_URL"):
        ready.append("sms")
    return ready


def check_ready_for_production() -> None:
    """The live site must send for real: called when the app starts with APP_ENV=production."""
    if backend() != "live":
        raise RuntimeError("APP_ENV=production needs NOTIFY_BACKEND=live: with the log backend nobody receives a code or an alert")
    if not configured_channels():
        raise RuntimeError("NOTIFY_BACKEND=live but no channel is set up: set SMTP_HOST and SMTP_FROM, or WHATSAPP_TOKEN and WHATSAPP_PHONE_ID, or SMS_WEBHOOK_URL")


def _post_json(url: str, payload: dict, token: str = "") -> None:
    if not url.lower().startswith(("https://", "http://")):
        raise NotConfigured("the address must start with https:// (or http:// inside a private network)")
    headers = {"Content-Type": "application/json"}
    if token:
        headers["Authorization"] = f"Bearer {token}"
    request = urllib.request.Request(url, data=json.dumps(payload).encode(), headers=headers, method="POST")  # noqa: S310
    with urllib.request.urlopen(request, timeout=TIMEOUT) as response:  # noqa: S310 (the scheme is checked above)  # raises on an error status
        response.read()


def _send_email(to: str, text: str) -> None:
    if "email" not in configured_channels():
        raise NotConfigured("email")
    message = EmailMessage()
    message["Subject"] = "SYRIAbnb"
    message["From"] = _env("SMTP_FROM")
    message["To"] = to
    message.set_content(text)
    port = int(_env("SMTP_PORT") or 587)
    with smtplib.SMTP(_env("SMTP_HOST"), port, timeout=TIMEOUT) as server:
        if _env("SMTP_STARTTLS") != "0":
            server.starttls(context=ssl.create_default_context())  # check the certificate (BE4-03)
        if _env("SMTP_USER"):
            server.login(_env("SMTP_USER"), _env("SMTP_PASSWORD"))
        server.send_message(message)


def _send_whatsapp(to: str, text: str) -> None:
    if "whatsapp" not in configured_channels():
        raise NotConfigured("whatsapp")
    digits = "".join(ch for ch in to if ch.isdigit())
    if _env("WHATSAPP_TEMPLATE"):
        # a template variable may not contain line breaks
        flat = " | ".join(part.strip() for part in text.splitlines() if part.strip())
        body = {"messaging_product": "whatsapp", "to": digits, "type": "template",
                "template": {"name": _env("WHATSAPP_TEMPLATE"), "language": {"code": _env("WHATSAPP_TEMPLATE_LANG") or "en"},
                             "components": [{"type": "body", "parameters": [{"type": "text", "text": flat}]}]}}
    else:
        body = {"messaging_product": "whatsapp", "to": digits, "type": "text", "text": {"body": text}}
    _post_json(f"https://graph.facebook.com/{GRAPH_VERSION}/{_env('WHATSAPP_PHONE_ID')}/messages", body, _env("WHATSAPP_TOKEN"))


def _send_sms(to: str, text: str) -> None:
    if "sms" not in configured_channels():
        raise NotConfigured("sms")
    _post_json(_env("SMS_WEBHOOK_URL"), {"to": to, "text": text}, _env("SMS_WEBHOOK_TOKEN"))


_LIVE = {"email": _send_email, "whatsapp": _send_whatsapp, "sms": _send_sms}


def send(channel: str, to: str | None, text: str) -> bool:
    """Send a message; returns False when there is nowhere to send it. Raises when the provider fails."""
    if channel not in CHANNELS:
        raise ValueError(f"unknown channel {channel}")
    if not to:
        return False
    mode = backend()
    if mode == "log":
        outbox.append(Message(channel, to, text))
        del outbox[:-200]  # keep the latest only: the log is the record
        log.warning("[%s to %s] %s", channel, to, text)
        return True
    if mode != "live":
        raise RuntimeError(f"unknown NOTIFY_BACKEND {mode!r}: use log or live")
    _LIVE[channel](to, text)
    log.info("sent a %s message to ...%s", channel, to[-3:])  # never the text: it can be a code
    return True


# ---- the queue (OPS-03): alerts are saved before they are sent, so a restart or a provider outage loses nothing

MAX_ATTEMPTS = 6
BACKOFF = (30, 120, 480, 1920, 7200)  # seconds to wait after the 1st, 2nd... failure


def _now() -> datetime:
    return datetime.now(timezone.utc)


class QueuedMessage(Base):
    __tablename__ = "message_queue"

    id: Mapped[int] = mapped_column(primary_key=True)
    channel: Mapped[str] = mapped_column(String(10))
    to: Mapped[str] = mapped_column(String(254))
    text: Mapped[str] = mapped_column(String(2000))  # emptied once sent: it can hold a booking reference
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_now, index=True)
    next_try_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_now, index=True)
    attempts: Mapped[int] = mapped_column(Integer, default=0)
    sent_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    last_error: Mapped[str | None] = mapped_column(String(80))  # the kind of error, never the message


def enqueue(db: Session, channel: str, to: str, text: str) -> None:
    db.add(QueuedMessage(channel=channel, to=to, text=text[:2000]))


_delivery_lock = threading.Lock()
LAST_RUN: dict = {}


def _aware(value: datetime) -> datetime:
    return value if value.tzinfo else value.replace(tzinfo=timezone.utc)


def deliver_due(db: Session, now: datetime | None = None) -> int:
    """Send what is due; a failure is tried again later (30 s, 2 min, 8 min, 32 min, 2 h), then given up. Returns how many were sent."""
    with _delivery_lock:  # one run at a time, the next one waits and then sees what the first did: no message goes out twice (BE4-04)
        return _deliver_due(db, now or _now())


def _deliver_due(db: Session, now: datetime) -> int:
    sent = 0
    # First tries before retries (then the oldest): a new alert is never stuck behind alerts that keep failing (BE4-05). The
    # rows are read in a larger batch and "is it due?" is decided here, not in SQL: fifty alerts waiting for a retry cannot
    # hide the ones that are due.
    waiting = db.scalars(select(QueuedMessage).where(QueuedMessage.sent_at.is_(None), QueuedMessage.attempts < MAX_ATTEMPTS)
                         .order_by(QueuedMessage.attempts, QueuedMessage.next_try_at, QueuedMessage.id).limit(1000)).all()
    due = [row for row in waiting if _aware(row.next_try_at) <= now][:50]
    LAST_RUN.update(waiting=len(waiting), due=len(due), now=str(now), send=getattr(send, "__name__", "?"), thread=threading.current_thread().name)  # what the last run saw (for the tests)
    for row in due:
        try:
            send(row.channel, row.to, row.text)
            row.sent_at, row.text, row.last_error = now, "", None
            sent += 1
        except Exception as error:
            row.attempts += 1
            row.last_error = type(error).__name__[:80]
            row.next_try_at = now + timedelta(seconds=BACKOFF[min(row.attempts - 1, len(BACKOFF) - 1)])
            log.warning("could not send a %s message (try %s of %s): %s", row.channel, row.attempts, MAX_ATTEMPTS, row.last_error)
        db.commit()
    return sent


def purge_queue(db: Session, now: datetime | None = None) -> int:
    """Sent messages are forgotten after 2 days, given-up ones after 7."""
    now = now or _now()
    rows = db.scalars(select(QueuedMessage)).all()
    gone = 0
    for row in rows:
        old_sent = row.sent_at and _aware(row.sent_at) < now - timedelta(days=2)
        given_up = row.sent_at is None and row.attempts >= MAX_ATTEMPTS and _aware(row.created_at) < now - timedelta(days=7)
        if old_sent or given_up:
            db.delete(row)
            gone += 1
    db.commit()
    return gone
