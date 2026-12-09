from unittest.mock import Mock

from models.auth import LoginSession, PasswordReset, Signup
from models.users import User
from services.auth import accounts as auth
from services.auth import reset, sessions
from services.auth.passwords import hasher
from utils.clock import now


def test_signup_verify_login_and_logout_preserve_session_contract(client, db, monkeypatch):
    sender = Mock()
    monkeypatch.setattr(auth, "send_code", sender)
    credentials = {"email": "Hello@Example.com", "password": "password123"}
    assert client.post("/api/auth/signup", json=credentials).json() == {"ok": True}
    email, code = sender.call_args.args
    pending = db.get(Signup, email)
    assert pending and pending.code_hash != code

    invalid = client.post("/api/auth/verify", json={"email": email, "code": "abcdef"})
    assert invalid.status_code == 422
    verified = client.post("/api/auth/verify", json={"email": email, "code": code})
    assert verified.status_code == 200
    assert verified.json() == {"ok": True}
    assert "set-cookie" not in verified.headers
    assert client.get("/api/auth/me").status_code == 401
    logged_in = client.post("/api/auth/login", json=credentials)
    assert set(logged_in.json()) == {"id", "name", "email"}
    assert logged_in.json()["email"] == "hello@example.com"
    cookie = logged_in.headers["set-cookie"]
    assert "HttpOnly" in cookie and "SameSite=lax" in cookie and "Max-Age=2592000" in cookie
    assert client.get("/api/auth/me").json() == logged_in.json()

    token = client.cookies["ople_session"]
    assert db.get(LoginSession, sessions.digest(token)) is not None
    response = client.post("/api/auth/logout")
    assert response.json() == {"ok": True}
    assert "Max-Age=0" in response.headers["set-cookie"]
    assert db.get(LoginSession, sessions.digest(token)) is None
    assert client.get("/api/auth/me").status_code == 401
    assert client.post("/api/auth/logout").json() == {"ok": True}

    wrong = client.post("/api/auth/login", json={**credentials, "password": "wrong-password"})
    assert wrong.status_code == 401
    assert wrong.json() == {"detail": "이메일 또는 비밀번호가 올바르지 않습니다."}
    logged_in = client.post("/api/auth/login", json=credentials)
    assert client.get("/api/auth/me").json() == logged_in.json()


def test_password_reset_link_is_private_expiring_and_single_use(client, db, signed_in, monkeypatch):
    sender = Mock()
    monkeypatch.setattr(reset, "send_reset_link", sender)
    signed_in.password_hash = hasher.hash("old-password")
    db.add(signed_in)
    db.add(User(email="oauth@example.com", name="OAuth", google_sub="google-id"))
    db.commit()
    request = "/api/auth/password-reset/request"
    complete = "/api/auth/password-reset/complete"
    for address in ("missing@example.com", "oauth@example.com", signed_in.email, signed_in.email):
        assert client.post(request, json={"email": address}).json() == {"ok": True}
    sender.assert_called_once()
    address, link = sender.call_args.args
    path, token = link.split("#")
    assert address == signed_in.email and path.endswith("/reset-password")
    item = db.get(PasswordReset, signed_in.id)
    assert item is not None and item.token_hash == sessions.digest(token)
    item.expires_at = now()
    db.commit()
    password = {"password": "new-password"}
    assert client.post(complete, json={**password, "token": token}).status_code == 400
    assert client.post(request, json={"email": signed_in.email}).is_success
    token = sender.call_args.args[1].split("#")[1]
    assert client.post(complete, json={**password, "token": token}).is_success
    assert client.get("/api/auth/me").status_code == 401
    assert client.post(complete, json={**password, "token": token}).status_code == 400
    assert (
        client.post(
            "/api/auth/login", json={"email": address, "password": "old-password"}
        ).status_code
        == 401
    )
    assert client.post("/api/auth/login", json={"email": address, **password}).is_success
