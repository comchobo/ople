from datetime import timedelta
from unittest.mock import AsyncMock

import pytest
from fastapi import HTTPException
from sqlmodel import select

from models.auth import LoginSession, Signup
from models.users import User
from services.auth import accounts as auth
from services.auth import google, sessions
from utils.clock import now


@pytest.mark.anyio
async def test_signup_verifies_code_and_hashes_password(db, monkeypatch):
    sender = AsyncMock()
    monkeypatch.setattr(auth, "send_code", sender)
    await auth.start_signup(db, "Hello@Example.com", "password123")
    email, code = sender.call_args.args
    assert email == "hello@example.com" and len(code) == 6
    assert not (await db.exec(select(User))).all()
    pending = await db.get(Signup, email)
    assert pending.code_hash != code
    for _ in range(7):
        with pytest.raises(HTTPException):
            await auth.verify_signup(db, email, "not-a-code")
    user = await auth.verify_signup(db, email, code)
    assert await auth.check_password(user.password_hash, "password123")
    assert not await auth.check_password(user.password_hash, "wrong")
    assert await db.get(Signup, email) is None
    with pytest.raises(HTTPException):
        await auth.verify_signup(db, email, code)


@pytest.mark.anyio
async def test_code_expiration_and_resend_cooldown(db, monkeypatch):
    sender = AsyncMock()
    monkeypatch.setattr(auth, "send_code", sender)
    await auth.start_signup(db, "hello@example.com", "password123")
    with pytest.raises(HTTPException) as limited:
        await auth.start_signup(db, "hello@example.com", "password123")
    assert limited.value.status_code == 429
    pending = await db.get(Signup, "hello@example.com")
    pending.sent_at = now() - timedelta(minutes=11)
    pending.expires_at = now() - timedelta(minutes=1)
    db.add(pending)
    await db.commit()
    with pytest.raises(HTTPException):
        await auth.verify_signup(db, pending.email, sender.call_args.args[1])
    await auth.start_signup(db, pending.email, "new-password")
    assert sender.call_count == 2


@pytest.mark.anyio
async def test_google_and_verified_email_merge_in_both_orders(db, monkeypatch):
    sender = AsyncMock()
    monkeypatch.setattr(auth, "send_code", sender)
    await auth.start_signup(db, "hello@example.com", "password123")
    first = await auth.verify_signup(db, "hello@example.com", sender.call_args.args[1])
    linked = await google.google_user(db, "google-1", "HELLO@example.com", "이름")
    assert first.id == linked.id
    other = await google.google_user(db, "google-2", "other@example.com", "다른 이름")
    await auth.start_signup(db, "other@example.com", "password456")
    verified = await auth.verify_signup(db, "other@example.com", sender.call_args.args[1])
    assert other.id == verified.id
    assert len((await db.exec(select(User))).all()) == 2


@pytest.mark.anyio
async def test_unverified_signup_does_not_set_google_password(db, monkeypatch):
    monkeypatch.setattr(auth, "send_code", AsyncMock())
    await auth.start_signup(db, "hello@example.com", "attacker-password")
    user = await google.google_user(db, "google", "hello@example.com", "소유자")
    assert user.password_hash is None


@pytest.mark.anyio
async def test_session_expiry_and_logout(db):
    user = await google.google_user(db, "g", "hello@example.com", "이름")
    token = await sessions.create_session(db, user)
    assert (await sessions.current_user(db, token)).id == user.id
    login = await db.get(LoginSession, sessions.digest(token))
    assert token != login.token_hash
    login.expires_at = now() - timedelta(seconds=1)
    db.add(login)
    await db.commit()
    with pytest.raises(HTTPException) as expired:
        await sessions.current_user(db, token)
    assert expired.value.status_code == 401


@pytest.mark.anyio
async def test_mail_failure_does_not_create_pending_signup(db, monkeypatch):
    monkeypatch.setattr(auth, "send_code", AsyncMock(side_effect=RuntimeError("unavailable")))
    with pytest.raises(RuntimeError):
        await auth.start_signup(db, "hello@example.com", "password123")
    assert await db.get(Signup, "hello@example.com") is None
