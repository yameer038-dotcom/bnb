"""SYRIAbnb's own WhatsApp number, for guests' questions before they book.

One setting: SUPPORT_WHATSAPP in backend/.env (or the environment), for example
+963 9xx xxx xxx. Until it is set, the "Ask us on WhatsApp" button is not shown.
"""

import os

from fastapi import APIRouter

router = APIRouter(prefix="/api")


def support_digits() -> str | None:
    """International digits for wa.me, like the hosts' numbers: +963…, 00963… and 09… all give 963…."""
    from .handover import whatsapp_digits

    return whatsapp_digits(os.environ.get("SUPPORT_WHATSAPP", "").strip() or None)


@router.get("/settings/support")
def support() -> dict:
    return {"whatsapp": support_digits()}
