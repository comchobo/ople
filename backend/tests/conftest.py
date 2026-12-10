from uuid import uuid4

import pytest
from httpx import ASGITransport, AsyncClient
from sqlalchemy import text
from sqlalchemy.ext.asyncio import create_async_engine
from sqlalchemy.pool import NullPool, StaticPool
from sqlmodel import SQLModel
from sqlmodel.ext.asyncio.session import AsyncSession

import models  # noqa: F401
from db import engine as app_engine
from db import session
from main import app
from models.users import User
from services.auth.sessions import create_session


@pytest.fixture
def anyio_backend():
    return "asyncio"


@pytest.fixture
async def database():
    engine = create_async_engine("sqlite+aiosqlite://", poolclass=StaticPool)
    try:
        async with engine.begin() as connection:
            await connection.run_sync(SQLModel.metadata.create_all)
        yield engine
    finally:
        await engine.dispose()


@pytest.fixture
async def postgres_database():
    schema = "test_" + uuid4().hex
    admin = create_async_engine(app_engine.url, poolclass=NullPool)
    async with admin.begin() as conn:
        await conn.execute(text(f'CREATE SCHEMA "{schema}"'))
    options = f"-csearch_path={schema} -cstatement_timeout=5000"
    isolated = create_async_engine(app_engine.url.update_query_dict({"options": options}))
    try:
        async with isolated.begin() as conn:
            await conn.run_sync(SQLModel.metadata.create_all)
        yield isolated
    finally:
        await isolated.dispose()
        async with admin.begin() as conn:
            await conn.execute(text(f'DROP SCHEMA "{schema}" CASCADE'))
        await admin.dispose()


@pytest.fixture
async def db(database):
    async with AsyncSession(database, expire_on_commit=False) as value:
        yield value


@pytest.fixture
async def client(db):
    async def test_session():
        yield db

    app.dependency_overrides[session] = test_session
    try:
        async with AsyncClient(
            transport=ASGITransport(app=app), base_url="http://testserver", follow_redirects=True
        ) as test_client:
            yield test_client
    finally:
        app.dependency_overrides.pop(session)


@pytest.fixture
async def signed_in(client, db):
    user = User(email="hello@example.com", name="이름")
    db.add(user)
    await db.commit()
    client.cookies.set("ople_session", await create_session(db, user))
    return user


@pytest.fixture
def plans_data():
    from schemas.planners import KINDS

    return {
        "plans": [
            {
                "kind": kind,
                "title": f"미래 {i}",
                "description": "응답 기반 계획",
                "scores": {},
                "pieces": [
                    {
                        "id": f"p{i}",
                        "title": "실험",
                        "description": "작게 시도",
                        "category": "work",
                        "start": 0,
                        "duration": 6,
                    }
                ],
            }
            for i, kind in enumerate(KINDS)
        ]
    }
