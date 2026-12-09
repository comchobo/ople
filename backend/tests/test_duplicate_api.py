from copy import deepcopy
from datetime import datetime, timedelta
from uuid import uuid4

import pytest
from psycopg import errors
from sqlalchemy import event, text
from sqlalchemy.exc import OperationalError
from sqlmodel import Session, SQLModel, col, create_engine, select

from db import engine
from models.generations import Generation
from models.planners import Planner
from models.recordings import Recording
from models.users import User
from utils.clock import now


@pytest.fixture
def database():
    schema = "test_duplicate_" + uuid4().hex
    with engine.begin() as conn:
        conn.execute(text(f'CREATE SCHEMA "{schema}"'))
    isolated = create_engine(engine.url.update_query_dict({"options": f"-csearch_path={schema}"}))
    try:
        SQLModel.metadata.create_all(isolated)
        yield isolated
    finally:
        isolated.dispose()
        with engine.begin() as conn:
            conn.execute(text(f'DROP SCHEMA "{schema}" CASCADE'))


@pytest.fixture
def source(db, signed_in, plans_data):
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
    db.commit()
    return planner


def duplicate(client, source, body):
    return client.post(f"/api/planners/{source.id}/duplicate", json=body)


def test_edit_response_is_the_committed_snapshot(client, db, database, source):
    planner_id = source.id
    previous = source.plans[1]
    changed = {**previous, "title": "먼저 저장"}

    @event.listens_for(db, "after_commit", once=True)
    def remove_ink_after_save(_):
        with Session(database) as other:
            planner = other.get(Planner, planner_id)
            assert planner is not None
            plans = planner.plans
            plans[1].pop("ink")
            planner.replace_plans(plans)
            other.commit()

    response = client.patch(
        f"/api/planners/{planner_id}/plans",
        json={"edits": [{"index": 1, "previous": previous, "value": changed}]},
    )
    assert response.is_success and response.json()["plans"][1] == changed


def test_title_edit_preserves_saved_strokes(client, database, source):
    previous = source.plans[1]
    writes = []

    @event.listens_for(database, "before_cursor_execute")
    def observe(_conn, _cursor, statement, *_):
        if statement.startswith(("INSERT", "DELETE", "UPDATE")) and "stroke" in statement.lower():
            writes.append(statement)

    response = client.patch(
        f"/api/planners/{source.id}/plans",
        json={
            "edits": [{"index": 1, "previous": previous, "value": {**previous, "title": "새 제목"}}]
        },
    )
    assert response.is_success and response.json()["plans"][1]["ink"] == previous["ink"]
    assert writes == []


def test_plan_edits_preserve_other_saved_plans_and_reject_stale_same_plan(client, source):
    root = f"/api/planners/{source.id}"
    old = deepcopy(source.plans)
    assert client.patch(root, json={"name": "다른 기기에서 바꾼 이름"}).is_success
    for index in (0, 1):
        response = client.patch(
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
    response = client.patch(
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
    saved = client.get("/api/planners").json()[0]
    assert saved["name"] == "다른 기기에서 바꾼 이름"
    assert [plan["title"] for plan in saved["plans"][:2]] == ["편집 0", "편집 1"]


def test_copy_has_new_ids_utc_time_and_independent_content(client, db, database, source):
    recording = Recording(
        user_id=source.user_id,
        interview_id="i",
        question_index=0,
        filename="voice.webm",
        content_type="audio/webm",
    )
    job = Generation(
        user_id=source.user_id,
        recording_id=recording.id,
        planner_id=source.id,
        status="completed",
    )
    db.add(recording)
    db.flush()
    db.add(job)
    db.commit()
    before = now()
    response = duplicate(client, source, {})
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
    with Session(database) as reader:
        saved = reader.get(Planner, copy["id"])
        assert saved is not None and saved.model_dump(mode="json") == copy
        assert [r.id for r in reader.exec(select(Recording)).all()] == [recording.id]
        assert [j.planner_id for j in reader.exec(select(Generation)).all()] == [source.id]
    changed = deepcopy(copy["plans"])
    changed[0]["pieces"][0]["title"] = "사본 활동"
    changed[1]["scores"]["resources"] = 9
    assert client.put(
        f"/api/planners/{copy['id']}", json={"name": "수정", "plans": changed}
    ).is_success
    with Session(database) as reader:
        original = reader.get(Planner, source.id)
        assert original is not None and original.is_favorite and original.plans == source.plans
        saved = reader.get(Planner, copy["id"])
        assert saved is not None and saved.plans == changed


@pytest.mark.parametrize("body", [{}, {"name": None}, {"name": ""}, {"name": "  \t "}])
def test_default_name_preserves_suffix_within_limit(client, db, source, body):
    source.name = "🙂" * 100
    db.commit()
    response = duplicate(client, source, body)
    assert response.status_code == 201 and response.json()["name"] == "🙂" * 96 + "(사본)"


def test_trim_and_validate_name_without_writes_on_invalid_input(client, source):
    value = "🙂" * 100
    assert duplicate(client, source, {"name": " " + value + " "}).json()["name"] == value
    for body in ({"name": value + "x"}, {"name": 3}, {"unexpected": True}):
        assert duplicate(client, source, body).status_code == 422
    assert len(client.get("/api/planners").json()) == 2


def test_enforces_session_and_hides_ownership(client, db, source):
    other = User(name="타인", email="other@example.com")
    db.add(other)
    db.commit()
    foreign = Planner(name="타인 플래너", user_id=other.id, plans=[])
    db.add(foreign)
    db.commit()
    missing = client.post("/api/planners/absent/duplicate", json={})
    forbidden = duplicate(client, foreign, {})
    assert missing.status_code == forbidden.status_code == 404
    assert missing.json() == forbidden.json()
    assert len(client.get("/api/planners").json()) == 1
    client.cookies.clear()
    assert duplicate(client, source, {}).status_code == 401


@pytest.mark.parametrize("delete_target", ["original", "copy"])
def test_deleting_one_planner_preserves_the_other(client, database, source, delete_target):
    original = source.model_dump(mode="json")
    created = duplicate(client, source, {})
    assert created.status_code == 201
    copy = created.json()
    target, survivor = (original, copy) if delete_target == "original" else (copy, original)

    plans = deepcopy(target["plans"])
    plans[0]["pieces"][0]["title"] = "삭제 전 수정한 활동"
    plans[1]["scores"]["resources"] = 9
    edits = {"name": "삭제 전 수정", "plans": plans}
    path = f"/api/planners/{target['id']}"
    updated = client.put(path, json=edits)
    assert updated.status_code == 200
    assert updated.json()["name"] == edits["name"] and updated.json()["plans"] == plans

    assert client.delete(path).status_code == 200
    with Session(database) as reader:
        assert reader.get(Planner, target["id"]) is None
        remaining = reader.exec(select(Planner)).one()
        assert remaining.model_dump(mode="json") == survivor
    listing = client.get("/api/planners")
    assert listing.status_code == 200 and listing.json() == [survivor]


@pytest.mark.parametrize("action", ["edit", "delete"])
def test_copy_of_snapshot_survives_concurrent_change(client, db, database, source, action):
    original = deepcopy(source.plans)

    @event.listens_for(db, "before_flush", once=True)
    def change_source(*_):
        with Session(database) as other:
            other.connection().exec_driver_sql("SET LOCAL lock_timeout = '1s'")
            planner = other.get(Planner, source.id)
            assert planner is not None
            if action == "delete":
                other.delete(planner)
            else:
                planner.name = "조회 이후"
                planner.replace_plans([])
            other.commit()

    response = duplicate(client, source, {})
    assert response.status_code == 201
    copy = response.json()
    assert copy["name"] == "원본(사본)"
    assert [p["title"] for p in copy["plans"]] == [p["title"] for p in original]
    with Session(database) as reader:
        assert reader.get(Planner, copy["id"]) is not None
        updated = reader.get(Planner, source.id)
        if action == "delete":
            assert updated is None
        else:
            assert updated is not None and updated.name == "조회 이후" and updated.plans == []


@pytest.mark.parametrize(
    "constraint",
    [
        "CHECK (name <> '거부')",
        "UNIQUE (user_id) DEFERRABLE INITIALLY DEFERRED",
    ],
)
def test_insert_or_commit_rejection_rolls_back_only_copy(client, db, database, source, constraint):
    saved = client.put(
        f"/api/planners/{source.id}", json={"name": "자동저장", "plans": source.plans}
    )
    assert saved.status_code == 200
    with database.begin() as conn:
        conn.execute(text(f"ALTER TABLE planner ADD CONSTRAINT reject_copy {constraint}"))
    response = duplicate(client, source, {"name": "거부"})
    assert response.status_code == 500 and response.json()["code"] == "PLANNER_DUPLICATE_FAILED"
    assert not db.in_transaction()
    with Session(database) as reader:
        remaining = reader.exec(select(Planner)).one()
        assert remaining.id == source.id and remaining.name == "자동저장"


def test_response_preparation_failure_rolls_back_flushed_row(
    client, db, database, source, monkeypatch
):
    original_id = source.id
    inserted = []

    def fail_dump(self, **kwargs):
        with db.no_autoflush:
            inserted.append(db.exec(select(col(Planner.id)).where(Planner.id == self.id)).one())
        raise ValueError("response could not be prepared")

    monkeypatch.setattr(Planner, "model_dump_json", fail_dump)
    response = duplicate(client, source, {})
    assert response.status_code == 500 and response.json()["code"] == "PLANNER_DUPLICATE_FAILED"
    assert len(inserted) == 1 and inserted[0] != original_id
    assert not db.in_transaction()
    with Session(database) as reader:
        assert reader.exec(select(col(Planner.id))).all() == [original_id]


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
def test_commit_failure_classification_without_retry(
    client, db, database, source, monkeypatch, error, committed, code
):
    commit = db.commit
    calls = []

    def interrupted():
        calls.append(1)
        if committed:
            commit()
        raise OperationalError(None, None, error())

    monkeypatch.setattr(db, "commit", interrupted)
    response = duplicate(client, source, {})
    assert response.status_code == 500 and response.json()["code"] == code
    if code.endswith("UNKNOWN"):
        assert "목록" in response.json()["detail"]
    assert len(calls) == 1 and not db.in_transaction()
    with Session(database) as reader:
        assert len(reader.exec(select(col(Planner.id))).all()) == (2 if committed else 1)


def test_success_response_needs_no_query_after_commit(client, db, database, source):
    after_commit = False
    statements = []
    db.expire_on_commit = True

    @event.listens_for(db, "after_commit", once=True)
    def committed(_):
        nonlocal after_commit
        after_commit = True

    @event.listens_for(database, "before_cursor_execute")
    def record(_conn, _cursor, statement, *_):
        if after_commit:
            statements.append(statement)

    response = duplicate(client, source, {})
    assert response.status_code == 201 and response.json()["name"] == "원본(사본)"
    assert after_commit and statements == []
