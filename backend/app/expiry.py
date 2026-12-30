"""Requests that nobody answered must not hold dates or seats for ever (MON-02, MON-04).

A pending request ends when
- it is older than REQUEST_HOURS (48) and nothing is holding it up. A wallet payment still waiting for
  an admin to check the transfer is not the host's delay, so it keeps waiting;
- its first day has passed;
- another request for the same dates was accepted in the meantime (then it is declined).
The job runs when the server starts and every half hour; `decide` also runs it before an answer, so
nobody can accept a request that has already run out.
"""
import asyncio
import logging
from datetime import datetime, timedelta, timezone

from sqlalchemy import and_, func, or_, select
from sqlalchemy.orm import Session

from .availability import is_taken
from .clock import syria_today
from .data import WALLETS
from .models import BookingRecord

REQUEST_HOURS = 48
log = logging.getLogger("expiry")


def stale_clause(model, first_day, now: datetime, today):
    """SQL: a pending request that has run out (too old, or its first day is past)."""
    waiting_for_admin = and_(model.pay_method.in_(WALLETS), or_(model.payment_status.is_(None), model.payment_status == "unpaid"))
    # The 48 hours of the host start when the request could first be answered: at creation for a card, and when the
    # admin checked the transfer for a wallet (a check after 72 hours must not find the request already dead, BE5-02).
    started = func.coalesce(model.payment_checked_at, model.created_at)
    too_old = and_(started < now - timedelta(hours=REQUEST_HOURS), ~waiting_for_admin)
    return and_(model.status == "pending", or_(too_old, first_day < today))


def expire_stale(db: Session, now: datetime | None = None, today=None, decline_taken: bool = True) -> int:
    """Mark run-out requests `expired` and decline the ones whose dates were taken. Returns how many changed."""
    from .features.services.bookings import is_listing_taken
    from .features.services.models import ServiceBooking
    from .features.services.registry import SERVICES, SHARED_DAY

    now = now or datetime.now(timezone.utc)
    today = today or syria_today()
    changed = 0
    for model, first_day in ((BookingRecord, BookingRecord.check_in), (ServiceBooking, ServiceBooking.start_date)):
        for row in db.scalars(select(model).where(stale_clause(model, first_day, now, today))):
            row.status = "expired"
            changed += 1
    for row in db.scalars(select(BookingRecord).where(BookingRecord.status == "pending", decline_taken)):
        if is_taken(db, row.place_id, row.check_in, row.check_out, ignore=row.reference):
            row.status = "declined"
            changed += 1
    for row in db.scalars(select(ServiceBooking).where(ServiceBooking.status == "pending", decline_taken)):
        holds_dates = SERVICES[row.service].pattern not in SHARED_DAY
        if holds_dates and is_listing_taken(db, row.listing_id, row.start_date, row.end_date, ignore=row.reference):
            row.status = "declined"
            changed += 1
    if changed:
        db.commit()
    return changed


CHAT_DAYS = 90


def purge_old_chats(db: Session, now: datetime | None = None) -> int:
    """PRIV-03: assistant conversations are deleted CHAT_DAYS after their last message."""
    from .features.assistant import AssistantConversation

    cutoff = (now or datetime.now(timezone.utc)) - timedelta(days=CHAT_DAYS)
    deleted = db.query(AssistantConversation).filter(AssistantConversation.updated_at < cutoff).delete()
    db.commit()
    return deleted


def purge_old_data(db: Session) -> dict:
    """PRIV-01: what the app promised to forget, forgotten on time and not only when someone opens a screen.
    ID photos 30 days after the decision, finished sessions, used or expired codes and old login failures."""
    from .features.trust import LoginFailure, OneTimeCode
    from .features.verification import purge_old_photos
    from .models import AuthSession

    purge_old_photos(db)
    now = AuthSession.now()  # naive UTC, as these tables store it
    gone = {
        "sessions": db.query(AuthSession).filter(AuthSession.expires_at <= now).delete(),
        "codes": db.query(OneTimeCode).filter(OneTimeCode.expires_at <= now - timedelta(days=1)).delete(),
        "login_failures": db.query(LoginFailure).filter(LoginFailure.at <= now - timedelta(days=1)).delete(),
    }
    db.commit()
    return gone


async def run_outbox_forever(every_seconds: int = 30) -> None:
    """Sends queued alerts that are due (see features/notify.py), and forgets old ones."""
    from .db import SessionLocal
    from .features import notify

    def once() -> None:
        with SessionLocal() as db:
            if notify.backend() == "live":
                notify.deliver_due(db)
            notify.purge_queue(db)

    while True:
        try:
            await asyncio.to_thread(once)
        except Exception:
            log.exception("sending queued alerts failed")
        await asyncio.sleep(every_seconds)


async def run_forever(every_seconds: int = 1800) -> None:
    """Background loop started with the server (see main.lifespan): closes old requests, deletes old chats, ID photos and expired sessions and codes."""
    from .db import SessionLocal

    def once() -> None:
        from .features.medical_files import sweep_orphans
        from .features.medical_reminders import send_due

        with SessionLocal() as db:
            n = expire_stale(db)
            if n:
                log.info("closed %s old requests", n)
            chats = purge_old_chats(db)
            if chats:
                log.info("deleted %s old assistant chats", chats)
            gone = purge_old_data(db)
            if any(gone.values()):
                log.info("deleted old data: %s", gone)
            orphans = sweep_orphans(db)
            if orphans:
                log.info("deleted %s medical files that had no record", orphans)
            reminded = send_due(db)
            if reminded:
                log.info("sent %s medical reminders", len(reminded))

    while True:
        try:
            await asyncio.to_thread(once)
        except Exception:  # never let one bad run stop the loop
            log.exception("closing old requests failed")
        await asyncio.sleep(every_seconds)
