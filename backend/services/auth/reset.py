import logging
import secrets
from datetime import UTC, timedelta

from botocore.exceptions import BotoCoreError, ClientError
from fastapi import HTTPException
from sqlalchemy import delete
from sqlmodel import Session, col, select

from config import origin
from models.auth import LoginSession, PasswordReset
from models.users import User
from services.auth.accounts import normalize
from services.auth.passwords import hasher
from services.auth.sessions import digest
from services.external.email import send_reset_link
from utils.clock import now

logger = logging.getLogger(__name__)
validity = timedelta(minutes=30)


def expiry(item: PasswordReset):
    return item.expires_at if item.expires_at.tzinfo else item.expires_at.replace(tzinfo=UTC)


def request_reset(db: Session, email: str):
    user = db.exec(select(User).where(User.email == normalize(email)).with_for_update()).first()
    if not user or not user.password_hash:
        return
    item = db.get(PasswordReset, user.id)
    if item and expiry(item) - validity + timedelta(minutes=1) > now():
        return
    token = secrets.token_urlsafe(32)
    try:
        send_reset_link(user.email, f"{origin()}/reset-password#{token}")
    except (BotoCoreError, ClientError, RuntimeError):
        logger.warning("Password reset email delivery failed")
        return
    if item is None:
        item = PasswordReset(user_id=user.id, token_hash=digest(token), expires_at=now() + validity)
    else:
        item.token_hash, item.expires_at = digest(token), now() + validity
    db.add(item)
    db.commit()


def complete_reset(db: Session, token: str, password: str):
    token_hash = digest(token)
    invalid = HTTPException(400, "재설정 링크가 올바르지 않거나 만료되었습니다.")
    user_id = db.exec(
        select(PasswordReset.user_id).where(PasswordReset.token_hash == token_hash)
    ).first()
    if not user_id:
        raise invalid
    user = db.exec(select(User).where(User.id == user_id).with_for_update()).first()
    item = db.get(PasswordReset, user_id)
    if (
        not user
        or not user.password_hash
        or not item
        or item.token_hash != token_hash
        or expiry(item) <= now()
    ):
        raise invalid
    user.password_hash = hasher.hash(password)
    db.add(user)
    db.delete(item)
    db.exec(delete(LoginSession).where(col(LoginSession.user_id) == user_id))
    db.commit()
