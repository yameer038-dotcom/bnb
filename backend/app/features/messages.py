"""Messages between a guest and the host of a place, inside the app.

A guest can message a host only after paying the 10% booking fee for that place:
a card payment, or a wallet payment an admin has confirmed, on a request that is
pending or accepted. One conversation per guest and place. Only its guest and host
may read or write it. Text is stored as typed and always shown as plain text.
"""

from datetime import datetime, timezone
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException
from pydantic import AfterValidator, BaseModel
from sqlalchemy.exc import IntegrityError
from sqlalchemy import DateTime, ForeignKey, String, UniqueConstraint, exists, func, or_, select
from sqlalchemy.orm import Mapped, Session, mapped_column

from ..limits import MAX_ROWS
from ..auth import require_user
from ..ratelimit import require
from ..db import Base, get_db
from ..models import BookingRecord, Place, User
from ..scam_rules import reasons as scam_reasons

router = APIRouter(prefix="/api")

MAX_LENGTH = 2000


def _now() -> datetime:
    return datetime.now(timezone.utc)


class Conversation(Base):
    __tablename__ = "conversations"
    __table_args__ = (UniqueConstraint("place_id", "guest_id"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    place_id: Mapped[str] = mapped_column(ForeignKey("places.id"), index=True)
    guest_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    host_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    # The last message each side has seen, for unread counts.
    guest_read_id: Mapped[int] = mapped_column(default=0)
    host_read_id: Mapped[int] = mapped_column(default=0)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_now)


class Message(Base):
    __tablename__ = "messages"

    id: Mapped[int] = mapped_column(primary_key=True)
    conversation_id: Mapped[int] = mapped_column(ForeignKey("conversations.id"), index=True)
    sender_id: Mapped[int] = mapped_column(ForeignKey("users.id"))
    text: Mapped[str] = mapped_column(String(MAX_LENGTH))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_now)
    # Set when the text asks to pay or carry on outside the app (app/scam_rules.py); the admin queue reads it.
    # On the message itself, so deleting a message can never leave a flag behind.
    scam_reasons: Mapped[str | None] = mapped_column(String(80))
    scam_reviewed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))


def _utc(value: datetime | None) -> datetime | None:
    """SQLite gives datetimes back without a zone; they are UTC."""
    return value.replace(tzinfo=timezone.utc) if value and value.tzinfo is None else value


UtcDatetime = Annotated[datetime, AfterValidator(_utc)]


class Start(BaseModel):
    place_id: str


class Text(BaseModel):
    text: str


class MessageOut(BaseModel):
    id: int
    text: str
    mine: bool
    created_at: UtcDatetime
    warning: bool = False  # it asks to pay or carry on outside the app: both people see a warning


class ConversationOut(BaseModel):
    id: int
    place_id: str
    place_name: dict[str, str]
    role: str  # guest or host: which side the signed-in user is on
    other_name: str
    last_text: str | None
    last_at: UtcDatetime | None
    unread: int


class ThreadOut(ConversationOut):
    messages: list[MessageOut]


def _check_text(text: str) -> str:
    """1 to 2000 characters, kept exactly as typed, but not only spaces."""
    if not 1 <= len(text) <= MAX_LENGTH or not text.strip():
        raise HTTPException(400, "message_length")
    return text


def _side(conversation: Conversation, user: User) -> str:
    if user.id == conversation.guest_id:
        return "guest"
    if user.id == conversation.host_id:
        return "host"
    raise HTTPException(403, "not_yours")


def _own_conversation(db: Session, conversation_id: int, user: User) -> tuple[Conversation, str]:
    conversation = db.get(Conversation, conversation_id)
    if conversation is None:
        raise HTTPException(404, "conversation_not_found")
    return conversation, _side(conversation, user)


def _read_id(conversation: Conversation, side: str) -> int:
    return (conversation.guest_read_id if side == "guest" else conversation.host_read_id) or 0


def _unread(db: Session, conversation: Conversation, user: User, side: str) -> int:
    return db.scalar(
        select(func.count(Message.id)).where(
            Message.conversation_id == conversation.id,
            Message.sender_id != user.id,
            Message.id > _read_id(conversation, side),
        )
    )


def _out(db: Session, conversation: Conversation, user: User) -> ConversationOut:
    side = _side(conversation, user)
    place = db.get(Place, conversation.place_id)
    other = db.get(User, conversation.host_id if side == "guest" else conversation.guest_id)
    last = db.scalars(
        select(Message).where(Message.conversation_id == conversation.id).order_by(Message.id.desc()).limit(1)
    ).first()
    return ConversationOut(
        id=conversation.id,
        place_id=place.id,
        place_name=place.name,
        role=side,
        other_name=other.name if other else "",
        last_text=last.text if last else None,
        last_at=last.created_at if last else None,
        unread=_unread(db, conversation, user, side),
    )


def has_paid_booking(db: Session, guest_id: int, place_id: str) -> bool:
    """The guest paid the booking fee for a stay at this place that is still on."""
    return bool(db.scalar(select(exists().where(
        BookingRecord.guest_id == guest_id,
        BookingRecord.place_id == place_id,
        BookingRecord.status.in_(("pending", "accepted")),
        or_(BookingRecord.pay_method == "card", BookingRecord.payment_status == "confirmed"),
    ))))


def _mine(user: User):
    return or_(Conversation.guest_id == user.id, Conversation.host_id == user.id)


@router.post("/conversations", response_model=ConversationOut)
def start(body: Start, db: Session = Depends(get_db), user: User = Depends(require_user)):
    """The signed-in guest's conversation about a place, made if needed."""
    place = db.get(Place, body.place_id)
    # A home the host has hidden (renovation, a break) keeps its accepted bookings: the guest must still be able to ask (BE4-19).
    if place is None or place.status == "suspended":
        raise HTTPException(404, "place_not_found")
    if place.owner_id is None:
        raise HTTPException(409, "no_host")
    if place.owner_id == user.id:
        raise HTTPException(400, "own_place")
    if not has_paid_booking(db, user.id, place.id):
        raise HTTPException(403, "pay_first")

    def mine():
        return db.scalars(select(Conversation).where(Conversation.place_id == place.id, Conversation.guest_id == user.id)).first()

    conversation = mine()
    if conversation is None:
        conversation = Conversation(place_id=place.id, guest_id=user.id, host_id=place.owner_id)
        db.add(conversation)
        try:
            db.commit()
        except IntegrityError:  # a double click: the other request made it a moment ago (BE4-20)
            db.rollback()
            conversation = mine()
    return _out(db, conversation, user)


@router.get("/conversations", response_model=list[ConversationOut])
def inbox(db: Session = Depends(get_db), user: User = Depends(require_user)):
    """Conversations with at least one message, latest activity first."""
    latest = func.max(Message.id)
    rows = db.execute(
        select(Conversation, latest)
        .join(Message, Message.conversation_id == Conversation.id)
        .where(_mine(user))
        .group_by(Conversation.id)
        .order_by(latest.desc())
        .limit(MAX_ROWS)
    ).all()
    return [_out(db, conversation, user) for conversation, _ in rows]


@router.get("/conversations/unread")
def unread(db: Session = Depends(get_db), user: User = Depends(require_user)):
    conversations = db.scalars(select(Conversation).where(_mine(user))).all()
    return {"unread": sum(_unread(db, c, user, _side(c, user)) for c in conversations)}


@router.get("/conversations/{conversation_id}", response_model=ThreadOut)
def thread(conversation_id: int, db: Session = Depends(get_db), user: User = Depends(require_user)):
    """The whole thread, oldest first; opening it marks it read."""
    conversation, side = _own_conversation(db, conversation_id, user)
    messages = db.scalars(
        select(Message).where(Message.conversation_id == conversation.id).order_by(Message.id)
    ).all()
    if messages:
        setattr(conversation, f"{side}_read_id", messages[-1].id)
        db.commit()
    return ThreadOut(
        **_out(db, conversation, user).model_dump(),
        messages=[MessageOut(id=m.id, text=m.text, mine=m.sender_id == user.id, created_at=m.created_at,
                             warning=bool(scam_reasons(m.text))) for m in messages],
    )


@router.post("/conversations/{conversation_id}/messages", response_model=MessageOut, status_code=201)
def write(conversation_id: int, body: Text, db: Session = Depends(get_db), user: User = Depends(require_user)):
    conversation, side = _own_conversation(db, conversation_id, user)
    require("message", user, per_user=120, per_ip=300)  # one account cannot flood a host's inbox (BE4-S7)
    if side == "guest" and not has_paid_booking(db, user.id, conversation.place_id):
        raise HTTPException(403, "pay_first")
    message = Message(conversation_id=conversation.id, sender_id=user.id, text=_check_text(body.text))
    found = scam_reasons(message.text)
    message.scam_reasons = ",".join(found) or None  # delivered all the same
    db.add(message)
    db.flush()
    # Writing means having read everything before.
    setattr(conversation, f"{side}_read_id", message.id)
    db.commit()
    return MessageOut(id=message.id, text=message.text, mine=True, created_at=message.created_at, warning=bool(found))
