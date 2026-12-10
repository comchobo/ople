import hashlib
import secrets
from datetime import timedelta

from fastapi import HTTPException
from sqlmodel.ext.asyncio.session import AsyncSession

from models.auth import LoginSession
from models.users import User
from utils.clock import now


def digest(value: str) -> str:
    return hashlib.sha256(value.encode()).hexdigest()


async def create_session(db: AsyncSession, user: User) -> str:
    token = secrets.token_urlsafe(32)
    db.add(
        LoginSession(
            token_hash=digest(token), user_id=user.id, expires_at=now() + timedelta(days=30)
        )
    )
    await db.commit()
    return token


async def current_user(db: AsyncSession, token: str | None) -> User:
    login = await db.get(LoginSession, digest(token or ""))
    if not login or login.expires_at <= now():
        raise HTTPException(401, "로그인이 필요합니다.")
    user = await db.get(User, login.user_id)
    if not user:
        raise HTTPException(401, "로그인이 필요합니다.")
    return user


async def delete_session(db: AsyncSession, token: str | None):
    login = await db.get(LoginSession, digest(token or ""))
    if login:
        await db.delete(login)
        await db.commit()
