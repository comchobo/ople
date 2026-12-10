from unittest.mock import AsyncMock
from uuid import uuid4

import pytest
from anyio import Event, create_task_group, fail_after
from sqlmodel import select
from sqlmodel.ext.asyncio.session import AsyncSession

from db import session
from main import app
from models.generations import Generation
from models.planners import Planner
from models.recordings import Recording
from models.users import User
from schemas.planners import Plans
from services.auth import sessions
from services.planner import generations


@pytest.fixture
async def completed_interview(db, signed_in):
    return await save_interview(db, signed_in.id)


async def save_interview(db, user_id):
    answers = []
    for index in range(10):
        item = Recording(
            user_id=user_id,
            interview_id="interview",
            question_index=index,
            filename=f"{index}.webm",
            content_type="audio/webm",
            question=f"질문 {index}",
            transcript=f"답변 {index}",
        )
        db.add(item)
        await db.flush()
        answers.append(
            {"question": f"질문 {index}", "answer": f"답변 {index}", "recording_id": item.id}
        )
    await db.commit()
    return {"interview_id": "interview", "answers": answers, "summary": "나의 이야기"}


@pytest.mark.anyio
async def test_concurrent_submissions_return_the_same_job(
    client, postgres_database, monkeypatch, plans_data
):
    async with AsyncSession(postgres_database, expire_on_commit=False) as db:
        user = User(email="hello@example.com", name="이름")
        db.add(user)
        await db.commit()
        client.cookies.set("ople_session", await sessions.create_session(db, user))
        body = await save_interview(db, user.id)
    body.pop("summary")
    monkeypatch.setattr(generations, "engine", postgres_database)
    generator = AsyncMock(return_value=Plans.model_validate(plans_data))
    monkeypatch.setattr(generations, "generate_plans", generator)

    arrivals = 0
    both_inserting = Event()

    class ConcurrentSession(AsyncSession):
        async def commit(self):
            nonlocal arrivals
            if any(isinstance(obj, Generation) for obj in self.new):
                arrivals += 1
                if arrivals == 2:
                    both_inserting.set()
                await both_inserting.wait()
            await super().commit()

    async def request_session():
        async with ConcurrentSession(postgres_database, expire_on_commit=False) as db:
            yield db

    monkeypatch.setitem(app.dependency_overrides, session, request_session)
    url = f"/api/generations/{uuid4()}"
    returned_ids = []

    async def submit():
        response = await client.post(url, json=body)
        assert response.status_code == 200
        returned_ids.append(response.json()["id"])

    with fail_after(5):
        async with create_task_group() as tasks:
            tasks.start_soon(submit)
            tasks.start_soon(submit)

    jobs = (await client.get("/api/generations")).json()
    assert len(jobs) == 1 and jobs[0]["status"] == "completed"
    assert returned_ids == [jobs[0]["id"], jobs[0]["id"]]
    generator.assert_awaited_once()


@pytest.mark.anyio
async def test_generation_creation_run_retry_and_user_isolation(
    client, db, database, signed_in, completed_interview, monkeypatch, plans_data
):
    monkeypatch.setattr(generations, "engine", database)
    generator = AsyncMock(
        side_effect=[RuntimeError("unavailable"), Plans.model_validate(plans_data)]
    )
    monkeypatch.setattr(generations, "generate_plans", generator)
    job_id = str(uuid4())
    url = f"/api/generations/{job_id}"
    assert (
        await client.post("/api/generations/not-a-uuid", json=completed_interview)
    ).status_code == 400
    created = await client.post(url, json=completed_interview)
    assert created.status_code == 200
    assert set(created.json()) == {"id", "status", "planner_id", "error", "created_at"}
    assert created.json()["status"] == "pending"
    assert (await client.post(url, json=completed_interview)).json() == created.json()
    assert len((await db.exec(select(Generation))).all()) == 1
    assert (await client.get("/api/generations")).json() == [created.json()]
    failed = (await client.post(url + "/run")).json()
    assert failed["status"] == "failed" and failed["error"]
    completed = (await client.post(url + "/run")).json()
    assert completed["status"] == "completed" and completed["planner_id"]
    assert (await client.post(url + "/run")).json() == completed
    assert generator.call_count == 2
    assert len((await db.exec(select(Planner))).all()) == 1

    other = User(email="other@example.com", name="다른 사용자")
    db.add(other)
    await db.commit()
    client.cookies.set("ople_session", await sessions.create_session(db, other))
    assert (await client.get("/api/generations")).json() == []
    assert (await client.post(url, json=completed_interview)).status_code == 404
    assert (await client.post(url + "/run")).status_code == 404
    assert generator.call_count == 2


@pytest.mark.anyio
async def test_generation_rejects_mismatched_recording_without_creating_job(
    client, db, completed_interview
):
    completed_interview["answers"][0]["recording_id"] = completed_interview["answers"][1][
        "recording_id"
    ]
    response = await client.post(f"/api/generations/{uuid4()}", json=completed_interview)
    assert response.status_code == 400
    assert response.json() == {"detail": "인터뷰 녹음 정보가 올바르지 않습니다."}
    assert (await db.exec(select(Generation))).all() == []


@pytest.mark.anyio
async def test_completed_answers_start_generation_without_exposing_or_requiring_summary(
    client, database, completed_interview, monkeypatch, plans_data
):
    monkeypatch.setattr(generations, "engine", database)
    generator = AsyncMock(return_value=Plans.model_validate(plans_data))
    monkeypatch.setattr(generations, "generate_plans", generator)
    completed_interview.pop("summary")
    url = f"/api/generations/{uuid4()}"
    created = await client.post(url, json=completed_interview)
    assert created.json()["status"] == "pending"
    finished = (await client.get("/api/generations")).json()[0]
    assert finished["status"] == "completed" and finished["planner_id"]
    assert "answers" not in finished and "summary" not in finished
    assert (await client.post(url, json=completed_interview)).json() == finished
    generator.assert_called_once_with(completed_interview)


@pytest.mark.anyio
async def test_tenth_upload_persists_generation_without_another_client_request(
    client, database, completed_interview, monkeypatch, plans_data, tmp_path
):
    from services.recording import storage, uploads

    monkeypatch.setattr(storage, "RECORDINGS_DIR", tmp_path)
    monkeypatch.setattr(uploads, "transcribe", AsyncMock(return_value="마지막 답변"))
    monkeypatch.setattr(generations, "engine", database)
    generator = AsyncMock(return_value=Plans.model_validate(plans_data))
    monkeypatch.setattr(generations, "generate_plans", generator)
    job_id = str(uuid4())
    data = {
        "interview_id": "interview",
        "question_index": "9",
        "duration": "3",
        "question": "마지막 질문",
        "job_id": job_id,
        "previous_recording_ids": [a["recording_id"] for a in completed_interview["answers"][:9]],
    }
    for expected in ("pending", "completed"):
        response = await client.post(
            "/api/interview/recording",
            data=data,
            files={"audio": ("answer.webm", b"audio", "audio/webm")},
        )
        assert response.is_success, response.text
        assert response.json()["job"]["status"] == expected
    generator.assert_called_once()
    assert generator.call_args.args[0]["answers"][-1]["answer"] == "마지막 답변"
    assert (await client.get("/api/generations")).json()[0]["id"] == job_id
