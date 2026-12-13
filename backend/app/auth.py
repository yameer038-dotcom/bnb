"""Passwords, sessions and the current user."""

import hashlib
import hmac
import os
import secrets
from datetime import timedelta

from fastapi import Depends, HTTPException, Request, Response
from sqlalchemy.orm import Session

from .db import get_db
from .models import AuthSession, User

COOKIE = "session"
SESSION_DAYS = 30
_SCRYPT = {"n": 2**14, "r": 8, "p": 1, "dklen": 32}


def hash_password(password: str) -> str:
    salt = secrets.token_bytes(16)
    digest = hashlib.scrypt(password.encode(), salt=salt, **_SCRYPT)
    return f"scrypt${salt.hex()}${digest.hex()}"


def verify_password(password: str, stored: str) -> bool:
    try:
        _, salt, digest = stored.split("$")
        attempt = hashlib.scrypt(password.encode(), salt=bytes.fromhex(salt), **_SCRYPT)
    except ValueError:
        return False
    return hmac.compare_digest(attempt.hex(), digest)


# Checked against when the email is unknown, so both cases take the same time.
_DUMMY_HASH = hash_password(secrets.token_hex(8))


def check_login(db: Session, email: str, password: str) -> User | None:
    from .features import trust  # here, because the feature imports this module

    trust.guard_login(db, email)  # 429 after too many failures
    user = db.query(User).filter(User.email == email).one_or_none()
    ok = verify_password(password, user.password_hash if user else _DUMMY_HASH)
    trust.record_login(db, email, bool(user and ok))
    return user if user and ok else None


def _token_hash(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


def start_session(db: Session, response: Response, user: User) -> None:
    token = secrets.token_urlsafe(32)
    db.add(AuthSession(token_hash=_token_hash(token), user_id=user.id, expires_at=AuthSession.now() + timedelta(days=SESSION_DAYS)))
    db.commit()
    response.set_cookie(
        COOKIE,
        token,
        max_age=SESSION_DAYS * 86400,
        httponly=True,
        samesite="lax",
        secure=os.environ.get("SECURE_COOKIES") == "1",
        path="/",
    )


def end_session(db: Session, request: Request, response: Response) -> None:
    token = request.cookies.get(COOKIE)
    if token:
        db.query(AuthSession).filter(AuthSession.token_hash == _token_hash(token)).delete()
        db.commit()
    response.delete_cookie(COOKIE, path="/")


def optional_user(request: Request, db: Session = Depends(get_db)) -> User | None:
    token = request.cookies.get(COOKIE)
    if not token:
        return None
    session = db.get(AuthSession, _token_hash(token))
    if session is None or session.expires_at <= AuthSession.now():
        return None
    return db.get(User, session.user_id)


def require_user(user: User | None = Depends(optional_user)) -> User:
    if user is None:
        raise HTTPException(401, "sign_in")
    return user


def require_host(user: User = Depends(require_user)) -> User:
    if user.role != "host":
        raise HTTPException(403, "hosts_only")
    return user


def require_admin(user: User = Depends(require_user)) -> User:
    if user.role != "admin":
        raise HTTPException(403, "admins_only")
    return user
