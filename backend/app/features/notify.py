"""Sending messages: WhatsApp, SMS or email.

Every feature sends through `send`. With NOTIFY_BACKEND=log (the default) nothing
leaves the server: the message goes to the server log and to `outbox`, which tests
read. A real provider (WhatsApp Business, an SMS gateway, an email service) is added
as another backend once there is an account with one; until then nothing is sent.
"""

import logging
import os
from dataclasses import dataclass

log = logging.getLogger("notify")

CHANNELS = ("whatsapp", "sms", "email")


@dataclass
class Message:
    channel: str
    to: str
    text: str


outbox: list[Message] = []


def send(channel: str, to: str | None, text: str) -> bool:
    """Send a message; returns False when there is nowhere to send it."""
    if channel not in CHANNELS:
        raise ValueError(f"unknown channel {channel}")
    if not to:
        return False
    backend = os.environ.get("NOTIFY_BACKEND", "log")
    if backend != "log":
        raise RuntimeError(f"notify backend {backend!r} is not set up yet")
    outbox.append(Message(channel, to, text))
    del outbox[:-200]  # keep the latest only: the log is the record
    log.warning("[%s to %s] %s", channel, to, text)
    return True
