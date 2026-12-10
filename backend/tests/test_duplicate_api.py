from copy import deepcopy
from datetime import datetime, timedelta
from threading import Event as ThreadEvent

import pytest
from anyio import Event, create_task_group, fail_after, from_thread
from psycopg import errors
from sqlalchemy import event, text
from sqlalchemy.exc import OperationalError
from sqlalchemy.sql.dml import Insert
from sqlmodel import col, select
from sqlmodel.ext.asyncio.session import AsyncSession

import db as database_module
from db import session
from main import app
from models.generations import Generation
from models.planners import Planner
from models.recordings import Recording
from models.users import User
from utils.clock import now


@pytest.fixture
async def database(postgres_database):
    return postgres_database


@pytest.fixture
async def source(db, signed_in, plans_data):
    plans_data["plans"][1]["questions"] = ["무엇을 먼저 해볼까?", "누구에게 물어볼까?"]
    plans_data["plans"][1]["ink"] = {
        "strokes": [[{"x": 33, "y": 60, "pressure": 0.3}]],
        "erased_draft": [
            {"block": "piece:start:p1:title", "path": [{"x": 120, "y": 6, "pressure": 0.7}]}
        ],
    }
    plans_data["plans"][1]["scores"] = {
        "resources": 1,
        "appeal": 4,
        "confidence": 0,
        "coherence": 10,
    }
    planner = Planner(
        user_id=signed_in.id, name="원본", plans=plans_data["plans"], is_favorite=True
    )
    db.add(planner)
    await db.commit()
    return planner


async def duplicate(client, source, body):
    return await client.post(f"/api/planners/{source.id}/duplicate", json=body)


@pytest.mark.anyio
async def test_plan_edits_preserve_other_saved_plans_and_reject_stale_same_plan(client, source):
    root = f"/api/planners/{source.id}"
    old = deepcopy(source.plans)
    assert (await client.patch(root, json={"name": "다른 기기에서 바꾼 이름"})).is_success
    for index in (0, 1):
        response = await client.patch(
            root + "/plans",
            json={
                "edits": [
                    {
                        "index": index,
                        "previous": old[index],
                        "value": {**old[index], "title": f"편집 {index}"},
                    }
                ]
            },
        )
        assert response.is_success, response.text
    response = await client.patch(
        root + "/plans",
        json={
            "edits": [
                {
                    "index": 0,
                    "previous": old[0],
                    "value": {**old[0], "title": "오래된 화면의 수정"},
                }
            ]
        },
    )
    assert response.status_code == 409
    saved = (await client.get("/api/planners")).json()[0]
    assert saved["name"] == "다른 기기에서 바꾼 이름"
    assert [plan["title"] for plan in saved["plans"][:2]] == ["편집 0", "편집 1"]


@pytest.mark.anyio
async def test_copy_has_new_ids_utc_time_and_independent_content(client, db, database, source):
    recording = Recording(
        user_id=source.user_id,
        interview_id="i",
        question_index=0,
        filename="voice.webm",
        content_type="audio/webm",
    )
    job = Generation(
        user_id=source.user_id,
        planner_id=source.id,
        status="completed",
        payload={"recording_id": recording.id},
    )
    db.add_all([job, recording])
    await db.commit()
    before = now()
    response = await duplicate(client, source, {})
    assert response.status_code == 201
    copy = response.json()
    assert (copy["name"], copy["user_id"], copy["is_favorite"]) == (
        "원본(사본)",
        source.user_id,
        False,
    )
    assert source.id != copy["id"]
    timestamp = datetime.fromisoformat(copy["created_at"])
    assert before <= timestamp <= now() and timestamp.utcoffset() == timedelta(0)
    assert copy["created_at"] == copy["updated_at"]
    expected = deepcopy(source.plans)
    original_ids = {piece["id"] for plan in source.plans for piece in plan["pieces"]}
    new_ids = set()
    for original, copied in zip(expected, copy["plans"], strict=True):
        for piece, new in zip(original["pieces"], copied["pieces"], strict=True):
            assert new["id"] and new["id"] not in original_ids | new_ids
            new_ids.add(new["id"])
            if original.get("ink"):
                original["ink"]["erased_draft"][0]["block"] = f"piece:start:{new['id']}:title"
            piece["id"] = new["id"]
    assert expected == copy["plans"]
    async with AsyncSession(database) as reader:
        saved = await reader.get(Planner, copy["id"])
        assert saved is not None and saved.model_dump(mode="json") == copy
        assert [r.id for r in (await reader.exec(select(Recording))).all()] == [recording.id]
        assert [j.planner_id for j in (await reader.exec(select(Generation))).all()] == [source.id]
    changed = deepcopy(copy["plans"])
    changed[0]["pieces"][0]["title"] = "사본 활동"
    changed[1]["scores"]["resources"] = 9
    assert (
        await client.put(f"/api/planners/{copy['id']}", json={"name": "수정", "plans": changed})
    ).is_success
    async with AsyncSession(database) as reader:
        original = await reader.get(Planner, source.id)
        assert original is not None and original.is_favorite and original.plans == source.plans
        saved = await reader.get(Planner, copy["id"])
        assert saved is not None and saved.plans == changed


@pytest.mark.anyio
@pytest.mark.parametrize("body", [{}, {"name": None}, {"name": ""}, {"name": "  \t "}])
async def test_default_name_preserves_suffix_within_limit(client, db, source, body):
    source.name = "🙂" * 100
    await db.commit()
    response = await duplicate(client, source, body)
    assert response.status_code == 201 and response.json()["name"] == "🙂" * 96 + "(사본)"


@pytest.mark.anyio
async def test_trim_and_validate_name_without_writes_on_invalid_input(client, source):
    value = "🙂" * 100
    assert (await duplicate(client, source, {"name": " " + value + " "})).json()["name"] == value
    for body in ({"name": value + "x"}, {"name": 3}, {"unexpected": True}):
        assert (await duplicate(client, source, body)).status_code == 422
    assert len((await client.get("/api/planners")).json()) == 2


@pytest.mark.anyio
async def test_enforces_session_and_hides_ownership(client, db, source):
    other = User(name="타인", email="other@example.com")
    db.add(other)
    await db.commit()
    foreign = Planner(name="타인 플래너", user_id=other.id, plans=[])
    db.add(foreign)
    await db.commit()
    foreign_id, source_id = foreign.id, source.id
    missing = await client.post("/api/planners/absent/duplicate", json={})
    forbidden = await client.post(f"/api/planners/{foreign_id}/duplicate", json={})
    assert missing.status_code == forbidden.status_code == 404
    assert missing.json() == forbidden.json()
    assert len((await client.get("/api/planners")).json()) == 1
    client.cookies.clear()
    assert (await client.post(f"/api/planners/{source_id}/duplicate", json={})).status_code == 401


@pytest.mark.anyio
@pytest.mark.parametrize("delete_target", ["original", "copy"])
async def test_deleting_one_planner_preserves_the_other(client, database, source, delete_target):
    original = source.model_dump(mode="json")
    created = await duplicate(client, source, {})
    assert created.status_code == 201
    copy = created.json()
    target, survivor = (original, copy) if delete_target == "original" else (copy, original)

    plans = deepcopy(target["plans"])
    plans[0]["pieces"][0]["title"] = "삭제 전 수정한 활동"
    plans[1]["scores"]["resources"] = 9
    edits = {"name": "삭제 전 수정", "plans": plans}
    path = f"/api/planners/{target['id']}"
    updated = await client.put(path, json=edits)
    assert updated.status_code == 200
    assert updated.json()["name"] == edits["name"] and updated.json()["plans"] == plans

    assert (await client.delete(path)).status_code == 200
    async with AsyncSession(database) as reader:
        assert await reader.get(Planner, target["id"]) is None
        remaining = (await reader.exec(select(Planner))).one()
        assert remaining.model_dump(mode="json") == survivor
    listing = await client.get("/api/planners")
    assert listing.status_code == 200 and listing.json() == [survivor]


@pytest.mark.anyio
@pytest.mark.parametrize("action", ["edit", "delete"])
async def test_copy_of_snapshot_survives_concurrent_change(
    client, db, database, source, action, monkeypatch
):
    original = deepcopy(source.plans)
    execute = db.exec

    async def change_source(statement, *args, **kwargs):
        if not isinstance(statement, Insert):
            return await execute(statement, *args, **kwargs)
        async with AsyncSession(database) as other:
            connection = await other.connection()
            await connection.execute(text("SET LOCAL lock_timeout = '1s'"))
            planner = await other.get(Planner, source.id)
            assert planner is not None
            if action == "delete":
                await other.delete(planner)
            else:
                planner.name = "조회 이후"
                planner.plans = []
            await other.commit()
        return await execute(statement, *args, **kwargs)

    monkeypatch.setattr(db, "exec", change_source)
    response = await duplicate(client, source, {})
    assert response.status_code == 201
    copy = response.json()
    assert copy["name"] == "원본(사본)"
    assert [p["title"] for p in copy["plans"]] == [p["title"] for p in original]
    async with AsyncSession(database) as reader:
        assert await reader.get(Planner, copy["id"]) is not None
        updated = await reader.get(Planner, source.id)
        if action == "delete":
            assert updated is None
        else:
            assert updated is not None and updated.name == "조회 이후" and updated.plans == []


@pytest.mark.anyio
@pytest.mark.parametrize(
    "constraint",
    [
        "CHECK (name <> '거부')",
        "UNIQUE (user_id) DEFERRABLE INITIALLY DEFERRED",
    ],
)
async def test_insert_or_commit_rejection_rolls_back_only_copy(
    client, db, database, source, constraint
):
    source_id = source.id
    saved = await client.put(
        f"/api/planners/{source.id}", json={"name": "자동저장", "plans": source.plans}
    )
    assert saved.status_code == 200
    async with database.begin() as conn:
        await conn.execute(text(f"ALTER TABLE planner ADD CONSTRAINT reject_copy {constraint}"))
    response = await duplicate(client, source, {"name": "거부"})
    assert response.status_code == 500 and response.json()["code"] == "PLANNER_DUPLICATE_FAILED"
    assert not db.in_transaction()
    async with AsyncSession(database) as reader:
        remaining = (await reader.exec(select(Planner))).one()
        assert remaining.id == source_id and remaining.name == "자동저장"


@pytest.mark.anyio
async def test_response_preparation_failure_rolls_back_inserted_row(
    client, db, database, source, monkeypatch
):
    original_id = source.id
    inserted = []

    execute = db.exec

    async def capture_insert(statement, *args, **kwargs):
        result = await execute(statement, *args, **kwargs)
        if isinstance(statement, Insert):
            ids = (await execute(select(col(Planner.id)).where(Planner.id != original_id))).all()
            inserted.extend(ids)
        return result

    def fail_dump(self, **kwargs):
        raise ValueError("response could not be prepared")

    monkeypatch.setattr(db, "exec", capture_insert)
    monkeypatch.setattr(Planner, "model_dump_json", fail_dump)
    response = await duplicate(client, source, {})
    assert response.status_code == 500 and response.json()["code"] == "PLANNER_DUPLICATE_FAILED"
    assert len(inserted) == 1 and inserted[0] != original_id
    assert not db.in_transaction()
    async with AsyncSession(database) as reader:
        assert (await reader.exec(select(col(Planner.id)))).all() == [original_id]


@pytest.mark.anyio
@pytest.mark.parametrize(
    ("error", "committed", "code"),
    [
        (errors.SerializationFailure, False, "PLANNER_DUPLICATE_FAILED"),
        (errors.DeadlockDetected, False, "PLANNER_DUPLICATE_FAILED"),
        (errors.ConnectionFailure, False, "PLANNER_DUPLICATE_OUTCOME_UNKNOWN"),
        (errors.ConnectionFailure, True, "PLANNER_DUPLICATE_OUTCOME_UNKNOWN"),
        (errors.StatementCompletionUnknown, True, "PLANNER_DUPLICATE_OUTCOME_UNKNOWN"),
        (errors.TransactionResolutionUnknown, True, "PLANNER_DUPLICATE_OUTCOME_UNKNOWN"),
    ],
)
async def test_commit_failure_classification_without_retry(
    client, db, database, source, monkeypatch, error, committed, code
):
    commit = db.commit
    calls = []

    async def interrupted():
        calls.append(1)
        if committed:
            await commit()
        raise OperationalError(None, None, error())

    monkeypatch.setattr(db, "commit", interrupted)
    response = await duplicate(client, source, {})
    assert response.status_code == 500 and response.json()["code"] == code
    if code.endswith("UNKNOWN"):
        assert "목록" in response.json()["detail"]
    assert len(calls) == 1 and not db.in_transaction()
    async with AsyncSession(database) as reader:
        assert len((await reader.exec(select(col(Planner.id)))).all()) == (2 if committed else 1)


@pytest.mark.anyio
async def test_success_response_needs_no_query_after_commit(client, db, database, source):
    after_commit = False
    statements = []
    db.sync_session.expire_on_commit = True

    @event.listens_for(db.sync_session, "after_commit", once=True)
    def committed(_):
        nonlocal after_commit
        after_commit = True

    @event.listens_for(database.sync_engine, "before_cursor_execute")
    def record(_conn, _cursor, statement, *_):
        if after_commit:
            statements.append(statement)

    response = await duplicate(client, source, {})
    assert response.status_code == 201 and response.json()["name"] == "원본(사본)"
    assert after_commit and statements == []


@pytest.mark.anyio
@pytest.mark.parametrize("operation", ["copy", "edit"])
async def test_large_planner_serialization_does_not_block_health(
    client, db, source, monkeypatch, operation
):
    editable = source.plans[0]
    strokes = [[{"x": 33, "y": 60, "pressure": 0.3}] * 120] * 200
    source.plans = [editable, *[{**plan, "ink": {"strokes": strokes}} for plan in source.plans[1:]]]
    await db.commit()
    started, release = Event(), ThreadEvent()
    model_dump_json = Planner.model_dump_json

    def pause_response(self):
        from_thread.run_sync(started.set)
        assert release.wait(5)
        return model_dump_json(self)

    monkeypatch.setattr(Planner, "model_dump_json", pause_response)

    async def write_planner():
        if operation == "copy":
            response = await duplicate(client, source, {})
            assert response.status_code == 201
        else:
            response = await client.patch(
                f"/api/planners/{source.id}/plans",
                json={
                    "edits": [
                        {"index": 0, "previous": editable, "value": {**editable, "title": "저장"}}
                    ]
                },
            )
            assert response.status_code == 200
            assert response.json()["plans"][0]["title"] == "저장"
        assert len(response.json()["plans"][1]["ink"]["strokes"]) == 200

    with fail_after(5):
        async with create_task_group() as tasks:
            tasks.start_soon(write_planner)
            try:
                await started.wait()
                assert (await client.get("/api/health")).status_code == 200
            finally:
                release.set()


@pytest.mark.anyio
async def test_waiting_for_postgres_row_lock_does_not_block_another_request(
    client, database, source, monkeypatch
):
    monkeypatch.setattr(database_module, "engine", database)
    monkeypatch.delitem(app.dependency_overrides, session)
    planner_id = source.id
    updating = Event()
    finished = Event()

    def watch_update(_conn, _cursor, statement, *_):
        if statement.startswith("UPDATE planner"):
            updating.set()

    async def update_favorite():
        response = await client.put(
            f"/api/planners/{planner_id}/favorite", json={"is_favorite": False}
        )
        assert response.json() == {"is_favorite": False}
        finished.set()

    event.listen(database.sync_engine, "before_cursor_execute", watch_update)
    try:
        with fail_after(5):
            async with create_task_group() as tasks:
                async with database.begin() as blocker:
                    await blocker.execute(
                        text("SELECT id FROM planner WHERE id = :id FOR UPDATE"), {"id": planner_id}
                    )
                    tasks.start_soon(update_favorite)
                    await updating.wait()
                    assert (await client.get("/api/auth/me")).status_code == 200
                    assert not finished.is_set()
                await finished.wait()
    finally:
        event.remove(database.sync_engine, "before_cursor_execute", watch_update)
