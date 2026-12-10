from datetime import timedelta
from unittest.mock import AsyncMock

import pytest
from anyio import Event, create_task_group, fail_after, wait_all_tasks_blocked
from sqlmodel.ext.asyncio.session import AsyncSession

import db as database_module
from db import session
from main import app
from models.auth import LoginSession, PasswordReset, Signup
from models.users import User
from services.auth import accounts as auth
from services.auth import reset, sessions
from services.auth.passwords import hash_password
from utils.clock import now


@pytest.mark.anyio
async def test_slow_signup_delivery_does_not_block_verification(
    client, postgres_database, monkeypatch
):
    monkeypatch.setattr(database_module, "engine", postgres_database)
    monkeypatch.delitem(app.dependency_overrides, session)
    sender = AsyncMock()
    monkeypatch.setattr(auth, "send_code", sender)
    credentials = {"email": "ready@example.com", "password": "password123"}
    assert (await client.post("/api/auth/signup", json=credentials)).status_code == 200
    email, code = sender.call_args.args
    resend_email = "slow-0@example.com"
    assert (
        await client.post("/api/auth/signup", json={**credentials, "email": resend_email})
    ).is_success
    async with AsyncSession(postgres_database) as db:
        signup = await db.get(Signup, resend_email)
        assert signup is not None
        signup.sent_at = now() - timedelta(minutes=11)
        await db.commit()

    arrived, release = Event(), Event()
    sending = 0

    async def wait_for_delivery(_email, _code):
        nonlocal sending
        sending += 1
        if sending == 4:
            arrived.set()
        await release.wait()

    monkeypatch.setattr(auth, "send_code", wait_for_delivery)

    async def send(index):
        response = await client.post(
            "/api/auth/signup", json={**credentials, "email": f"slow-{index}@example.com"}
        )
        assert response.status_code == 200

    async def verify_contended_account():
        await client.post("/api/auth/verify", json={"email": resend_email, "code": "000000"})

    with fail_after(10):
        async with create_task_group() as tasks:
            for index in range(4):
                tasks.start_soon(send, index)
            await arrived.wait()
            for _ in range(4):
                tasks.start_soon(verify_contended_account)
            await wait_all_tasks_blocked()
            verified = await client.post("/api/auth/verify", json={"email": email, "code": code})
            assert verified.status_code == 200
            release.set()


@pytest.mark.anyio
async def test_slow_reset_resend_does_not_block_other_accounts(
    client, postgres_database, monkeypatch
):
    monkeypatch.setattr(database_module, "engine", postgres_database)
    monkeypatch.delitem(app.dependency_overrides, session)
    email, token = "reset@example.com", "a" * 43
    async with AsyncSession(postgres_database) as db:
        user = User(email=email, name="재설정", password_hash=await hash_password("old-password"))
        db.add(user)
        await db.flush()
        db.add(
            PasswordReset(
                user_id=user.id,
                token_hash=sessions.digest(token),
                expires_at=now() + timedelta(minutes=27),
            )
        )
        await db.commit()

    sending, release = Event(), Event()

    async def stall_reset(_email, _link):
        sending.set()
        await release.wait()

    sender = AsyncMock()
    monkeypatch.setattr(reset, "send_reset_link", stall_reset)
    monkeypatch.setattr(auth, "send_code", sender)

    async def resend():
        response = await client.post("/api/auth/password-reset/request", json={"email": email})
        assert response.json() == {"ok": True}

    async def complete():
        response = await client.post(
            "/api/auth/password-reset/complete", json={"token": token, "password": "new-password"}
        )
        assert response.status_code == 400  # The resend invalidates the previous link.

    with fail_after(10):
        async with create_task_group() as tasks:
            tasks.start_soon(resend)
            await sending.wait()
            for _ in range(4):
                tasks.start_soon(resend)
                tasks.start_soon(complete)
            await wait_all_tasks_blocked()
            response = await client.post(
                "/api/auth/signup", json={"email": "other@example.com", "password": "password123"}
            )
            assert response.status_code == 200
            address, code = sender.call_args.args
            assert (
                await client.post("/api/auth/verify", json={"email": address, "code": code})
            ).is_success
            release.set()


@pytest.mark.anyio
async def test_signup_verify_login_and_logout_preserve_session_contract(client, db, monkeypatch):
    sender = AsyncMock()
    monkeypatch.setattr(auth, "send_code", sender)
    credentials = {"email": "Hello@Example.com", "password": "password123"}
    assert (await client.post("/api/auth/signup", json=credentials)).json() == {"ok": True}
    email, code = sender.call_args.args
    pending = await db.get(Signup, email)
    assert pending and pending.code_hash != code

    invalid = await client.post("/api/auth/verify", json={"email": email, "code": "abcdef"})
    assert invalid.status_code == 422
    verified = await client.post("/api/auth/verify", json={"email": email, "code": code})
    assert verified.status_code == 200
    assert verified.json() == {"ok": True}
    assert "set-cookie" not in verified.headers
    assert (await client.get("/api/auth/me")).status_code == 401
    logged_in = await client.post("/api/auth/login", json=credentials)
    assert set(logged_in.json()) == {"id", "name", "email"}
    assert logged_in.json()["email"] == "hello@example.com"
    cookie = logged_in.headers["set-cookie"]
    assert "HttpOnly" in cookie and "SameSite=lax" in cookie and "Max-Age=2592000" in cookie
    assert (await client.get("/api/auth/me")).json() == logged_in.json()

    token = client.cookies["ople_session"]
    assert await db.get(LoginSession, sessions.digest(token)) is not None
    response = await client.post("/api/auth/logout")
    assert response.json() == {"ok": True}
    assert "Max-Age=0" in response.headers["set-cookie"]
    assert await db.get(LoginSession, sessions.digest(token)) is None
    assert (await client.get("/api/auth/me")).status_code == 401
    assert (await client.post("/api/auth/logout")).json() == {"ok": True}

    wrong = await client.post("/api/auth/login", json={**credentials, "password": "wrong-password"})
    assert wrong.status_code == 401
    assert wrong.json() == {"detail": "이메일 또는 비밀번호가 올바르지 않습니다."}
    logged_in = await client.post("/api/auth/login", json=credentials)
    assert (await client.get("/api/auth/me")).json() == logged_in.json()


@pytest.mark.anyio
async def test_password_reset_link_is_private_expiring_and_single_use(
    client, db, signed_in, monkeypatch
):
    sender = AsyncMock()
    monkeypatch.setattr(reset, "send_reset_link", sender)
    signed_in.password_hash = await hash_password("old-password")
    db.add(signed_in)
    db.add(User(email="oauth@example.com", name="OAuth", google_sub="google-id"))
    await db.commit()
    request = "/api/auth/password-reset/request"
    complete = "/api/auth/password-reset/complete"
    for address in ("missing@example.com", "oauth@example.com", signed_in.email, signed_in.email):
        assert (await client.post(request, json={"email": address})).json() == {"ok": True}
    sender.assert_called_once()
    address, link = sender.call_args.args
    path, token = link.split("#")
    assert address == signed_in.email and path.endswith("/reset-password")
    item = await db.get(PasswordReset, signed_in.id)
    assert item is not None and item.token_hash == sessions.digest(token)
    item.expires_at = now()
    await db.commit()
    password = {"password": "new-password"}
    assert (await client.post(complete, json={**password, "token": token})).status_code == 400
    assert (await client.post(request, json={"email": signed_in.email})).is_success
    token = sender.call_args.args[1].split("#")[1]
    assert (await client.post(complete, json={**password, "token": token})).is_success
    assert (await client.get("/api/auth/me")).status_code == 401
    assert (await client.post(complete, json={**password, "token": token})).status_code == 400
    assert (
        await client.post("/api/auth/login", json={"email": address, "password": "old-password"})
    ).status_code == 401
    assert (await client.post("/api/auth/login", json={"email": address, **password})).is_success
