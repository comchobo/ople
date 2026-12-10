import pytest
from psycopg import errors
from sqlalchemy import text
from sqlalchemy.exc import OperationalError
from sqlmodel.ext.asyncio.session import AsyncSession

from models.planners import Planner


@pytest.fixture
async def planner_id(db, signed_in):
    planner = Planner(user_id=signed_in.id, name="계획", plans=[])
    db.add(planner)
    await db.commit()
    return planner.id


@pytest.mark.anyio
@pytest.mark.parametrize("failure", [None, errors.SerializationFailure, errors.DeadlockDetected])
async def test_rejected_favorite(client, db, database, planner_id, monkeypatch, failure):
    if failure is None:
        connection = await db.connection()
        await connection.execute(
            text("""CREATE TRIGGER reject_favorite BEFORE UPDATE OF is_favorite ON planner
                           BEGIN SELECT RAISE(ABORT, 'favorite rejected'); END""")
        )
    else:

        async def reject():
            await db.flush()
            raise OperationalError(None, None, failure())

        monkeypatch.setattr(db, "commit", reject)

    response = await client.put(f"/api/planners/{planner_id}/favorite", json={"is_favorite": True})
    assert response.status_code == 500
    assert response.json() == {"detail": "favorite_not_saved"}
    assert not db.in_transaction()
    async with AsyncSession(database) as reader:
        planner = await reader.get(Planner, planner_id)
        assert planner is not None
        assert planner.is_favorite is False


@pytest.mark.anyio
@pytest.mark.parametrize("failure", [errors.ConnectionFailure, errors.StatementCompletionUnknown])
async def test_lost_commit_response(client, db, database, planner_id, monkeypatch, failure):
    commit = db.commit

    async def lose_response():
        await commit()
        raise OperationalError(None, None, failure())

    monkeypatch.setattr(db, "commit", lose_response)
    with pytest.raises(OperationalError):
        await client.put(f"/api/planners/{planner_id}/favorite", json={"is_favorite": True})
    async with AsyncSession(database) as reader:
        planner = await reader.get(Planner, planner_id)
        assert planner is not None
        assert planner.is_favorite is True
