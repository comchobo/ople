from typing import Annotated
from weakref import WeakValueDictionary

from anyio import CapacityLimiter, Lock
from fastapi import APIRouter, Cookie, HTTPException, Request, Response
from fastapi.responses import RedirectResponse
from sqlalchemy.exc import IntegrityError

from config import origin
from models.users import User
from routers.cookies import login_cookie, secure_cookie
from routers.dependencies import DB, CurrentUser
from schemas.auth import Credentials, ResetPassword, ResetRequest, Verify
from services.auth import accounts as auth
from services.auth import google, reset, sessions

router = APIRouter(prefix="/auth")
# Queue before taking a DB connection, without making verification wait for SES.
_delivery_slots = CapacityLimiter(4)
_verification_slots = CapacityLimiter(4)
_account_locks: WeakValueDictionary[tuple[str, str], Lock] = WeakValueDictionary()


def _account_lock(flow: str, account: str) -> Lock:
    key = (flow, account)
    lock = _account_locks.get(key)
    if lock is None:
        lock = _account_locks[key] = Lock()
    return lock


def public_user(user: User):
    return {"id": user.id, "name": user.name, "email": user.email}


@router.post("/signup")
async def signup(body: Credentials, db: DB):
    async with _account_lock("signup", auth.normalize(str(body.email))), _delivery_slots:
        try:
            await auth.start_signup(db, str(body.email), body.password)
        except IntegrityError:
            await db.rollback()
            raise HTTPException(409, "이미 처리 중인 가입 요청입니다.") from None
    return {"ok": True}


@router.post("/verify")
async def verify(body: Verify, db: DB):
    async with _account_lock("signup", auth.normalize(str(body.email))), _verification_slots:
        await auth.verify_signup(db, str(body.email), body.code)
    return {"ok": True}


@router.post("/login")
async def login(body: Credentials, db: DB, response: Response):
    user = await auth.login(db, str(body.email), body.password)
    login_cookie(response, await sessions.create_session(db, user))
    return public_user(user)


@router.get("/me")
async def me(user: CurrentUser):
    return public_user(user)


@router.post("/password-reset/request")
async def request_password_reset(body: ResetRequest, db: DB):
    user_id = await reset.reset_account(db, str(body.email))
    if user_id:
        async with _account_lock("reset", user_id), _delivery_slots:
            await reset.request_reset(db, user_id)
    return {"ok": True}


@router.post("/password-reset/complete")
async def complete_password_reset(body: ResetPassword, db: DB):
    token_hash = sessions.digest(body.token)
    user_id = await reset.token_account(db, token_hash)
    async with _account_lock("reset", user_id), _verification_slots:
        await reset.complete_reset(db, user_id, token_hash, body.password)
    return {"ok": True}


@router.post("/logout")
async def logout(db: DB, response: Response, ople_session: Annotated[str | None, Cookie()] = None):
    await sessions.delete_session(db, ople_session)
    response.delete_cookie("ople_session", path="/")
    return {"ok": True}


@router.get("/google")
async def google_start(db: DB):
    url, state = await google.start(db)
    response = RedirectResponse(url)
    response.set_cookie(
        "ople_oauth",
        state,
        max_age=600,
        httponly=True,
        secure=secure_cookie(),
        samesite="lax",
        path="/",
    )
    return response


@router.get("/google/callback")
async def google_callback(request: Request, db: DB):
    nonce, verifier = await google.consume_attempt(
        db, request.query_params.get("state", ""), request.cookies.get("ople_oauth", "")
    )
    try:
        user = await google.authenticate(db, request.query_params.get("code", ""), nonce, verifier)
        response = RedirectResponse(origin())
        login_cookie(response, await sessions.create_session(db, user))
    except Exception:
        await db.rollback()
        response = RedirectResponse(origin() + "/?auth_error=1")
    response.delete_cookie("ople_oauth", path="/")
    return response
