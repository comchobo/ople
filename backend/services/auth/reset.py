import logging
import secrets
from datetime import UTC, timedelta

from botocore.exceptions import BotoCoreError, ClientError
from fastapi import HTTPException
from sqlalchemy import delete
from sqlmodel import col, select
from sqlmodel.ext.asyncio.session import AsyncSession

from config import origin
from models.auth import LoginSession, PasswordReset
from models.users import User
from services.auth.accounts import normalize
from services.auth.passwords import hash_password
from services.auth.sessions import digest
from services.external.email import send_reset_link
from utils.clock import now

logger = logging.getLogger(__name__)
validity = timedelta(minutes=30)


def expiry(item: PasswordReset):
    return item.expires_at if item.expires_at.tzinfo else item.expires_at.replace(tzinfo=UTC)


async def reset_account(db: AsyncSession, email: str) -> str | None:
    user_id = (await db.exec(select(col(User.id)).where(User.email == normalize(email)))).first()
    await db.commit()
    return user_id


async def request_reset(db: AsyncSession, user_id: str):
    user = (await db.exec(select(User).where(User.id == user_id).with_for_update())).first()
    if not user or not user.password_hash:
        return
    item = await db.get(PasswordReset, user.id)
    if item and expiry(item) - validity + timedelta(minutes=1) > now():
        return
    token = secrets.token_urlsafe(32)
    try:
        await send_reset_link(user.email, f"{origin()}/reset-password#{token}")
    except (BotoCoreError, ClientError, RuntimeError):
        logger.warning("Password reset email delivery failed")
        return
    if item is None:
        item = PasswordReset(user_id=user.id, token_hash=digest(token), expires_at=now() + validity)
    else:
        item.token_hash, item.expires_at = digest(token), now() + validity
    db.add(item)
    await db.commit()


async def token_account(db: AsyncSession, token_hash: str) -> str:
    user_id = (
        await db.exec(select(PasswordReset.user_id).where(PasswordReset.token_hash == token_hash))
    ).first()
    await db.commit()
    if not user_id:
        raise HTTPException(400, "재설정 링크가 올바르지 않거나 만료되었습니다.")
    return user_id


async def complete_reset(db: AsyncSession, user_id: str, token_hash: str, password: str):
    user = (await db.exec(select(User).where(User.id == user_id).with_for_update())).first()
    item = await db.get(PasswordReset, user_id)
    if (
        not user
        or not user.password_hash
        or not item
        or item.token_hash != token_hash
        or expiry(item) <= now()
    ):
        raise HTTPException(400, "재설정 링크가 올바르지 않거나 만료되었습니다.")
    user.password_hash = await hash_password(password)
    db.add(user)
    await db.delete(item)
    await db.exec(delete(LoginSession).where(col(LoginSession.user_id) == user_id))
    await db.commit()
