from unittest.mock import AsyncMock

import httpx
import pytest
from anyio import Event, create_task_group, fail_after, wait_all_tasks_blocked
from sqlmodel import select
from sqlmodel.ext.asyncio.session import AsyncSession

import db as database_module
from db import session
from main import app
from models.recordings import InterviewQuestion, Recording
from models.users import User
from schemas.interviews import Question, Summary
from services.auth.sessions import create_session
from services.external.exceptions import ProviderError
from services.interview import questions, summaries
from services.recording import storage as recording_files
from services.recording import uploads as recordings


@pytest.mark.anyio
async def test_slow_transcription_caps_in_flight_uploads(
    client, postgres_database, monkeypatch, tmp_path
):
    monkeypatch.setattr(database_module, "engine", postgres_database)
    monkeypatch.delitem(app.dependency_overrides, session)
    monkeypatch.setattr(recording_files, "RECORDINGS_DIR", tmp_path)
    async with AsyncSession(postgres_database, expire_on_commit=False) as db:
        user = User(email="audio@example.com", name="녹음")
        db.add(user)
        await db.commit()
        client.cookies.set("ople_session", await create_session(db, user))

    ready, release = Event(), Event()
    arrivals = 0

    async def transcribe(_audio, _content_type):
        nonlocal arrivals
        arrivals += 1
        if arrivals == 4:
            ready.set()
        await release.wait()
        return "답변"

    monkeypatch.setattr(recordings, "transcribe", transcribe)

    async def upload(index):
        response = await client.post(
            "/api/interview/recording",
            files={"audio": ("answer.webm", b"audio", "audio/webm")},
            data={
                "interview_id": f"i{index}",
                "question_index": 0,
                "duration": 1,
                "question": "질문",
            },
        )
        assert response.status_code == 200 and response.json()["text"] == "답변"

    with fail_after(10):
        async with create_task_group() as tasks:
            for index in range(4):
                tasks.start_soon(upload, index)
            await ready.wait()
            tasks.start_soon(upload, 4)
            await wait_all_tasks_blocked()
            assert arrivals == 4
            assert postgres_database.pool.checkedout() == 0
            assert (await client.get("/api/auth/me")).status_code == 200
            release.set()
    assert arrivals == 5


@pytest.mark.anyio
async def test_provider_wait_does_not_block_another_request(client, signed_in, monkeypatch):
    started, release, finished = Event(), Event(), Event()
    monkeypatch.setenv("OLLAMA_API_KEY", "test-key")
    monkeypatch.setenv("OLLAMA_MODEL", "test-model")

    async def ollama(request):
        assert request.url.host == "ollama.com"
        started.set()
        await release.wait()
        return httpx.Response(200, json={"message": {"content": '{"question":"다음 질문"}'}})

    http_client = httpx.AsyncClient
    monkeypatch.setattr(
        httpx,
        "AsyncClient",
        lambda **kwargs: http_client(transport=httpx.MockTransport(ollama), **kwargs),
    )

    async def ask_question():
        response = await client.post(
            "/api/interview/question", json={"interview_id": "slow", "answers": []}
        )
        assert response.json() == {"question": "다음 질문"}
        finished.set()

    with fail_after(5):
        async with create_task_group() as tasks:
            tasks.start_soon(ask_question)
            await started.wait()
            assert (await client.get("/api/health")).status_code == 200
            assert not finished.is_set()
            release.set()
            await finished.wait()


@pytest.mark.anyio
async def test_question_and_summary_validate_answer_count_and_recording_ownership(
    client, db, signed_in, monkeypatch
):
    llm = AsyncMock(side_effect=[Question(question="다음 질문"), Summary(summary="핵심 가치")])
    monkeypatch.setattr(questions, "llm_json", llm)
    monkeypatch.setattr(summaries, "llm_json", llm)
    body = {"interview_id": "i", "answers": []}
    assert (await client.post("/api/interview/summary", json=body)).status_code == 400
    item = Recording(
        user_id=signed_in.id,
        interview_id="i",
        question_index=0,
        filename="0.webm",
        content_type="audio/webm",
    )
    db.add(item)
    await db.commit()
    body["answers"].append({"question": "질문", "answer": "답변", "recording_id": item.id})
    assert (await client.post("/api/interview/question", json=body)).json() == {
        "question": "다음 질문"
    }
    assert llm.call_args.args[2] == body
    assert "2번째" in llm.call_args.args[1]
    question = await db.get(InterviewQuestion, (signed_in.id, "i", 1))
    assert question is not None and question.text == "다음 질문"
    assert (await client.post("/api/interview/question", json=body)).json() == {
        "question": "다음 질문"
    }
    assert llm.call_count == 1
    item.user_id = "other"
    db.add(item)
    await db.commit()
    assert (await client.post("/api/interview/question", json=body)).status_code == 404
    item.user_id = signed_in.id
    item.interview_id = "wrong"
    db.add(item)
    await db.commit()
    assert (await client.post("/api/interview/question", json=body)).status_code == 400
    item.interview_id = "i"
    db.add(item)
    for index in range(1, 10):
        recording = Recording(
            user_id=signed_in.id,
            interview_id="i",
            question_index=index,
            filename=f"{index}.webm",
            content_type="audio/webm",
        )
        db.add(recording)
        await db.flush()
        body["answers"].append({"question": "질문", "answer": "답변", "recording_id": recording.id})
    await db.commit()
    assert (await client.post("/api/interview/question", json=body)).status_code == 400
    assert (await client.post("/api/interview/summary", json=body)).json() == {
        "summary": "핵심 가치"
    }
    assert llm.call_args.args[2] == body
    assert llm.call_count == 2


@pytest.mark.anyio
@pytest.mark.parametrize("audio", [b"", b"x" * (20 * 1024 * 1024 + 1)])
async def test_invalid_audio_size_is_rejected_before_storage_or_transcription(
    client, db, signed_in, tmp_path, monkeypatch, audio
):
    monkeypatch.setattr(recording_files, "RECORDINGS_DIR", tmp_path)
    transcribe = AsyncMock()
    monkeypatch.setattr(recordings, "transcribe", transcribe)
    response = await client.post(
        "/api/interview/recording",
        files={"audio": ("voice.webm", audio, "audio/webm")},
        data={"interview_id": "i", "question_index": "0", "duration": "3", "question": "질문"},
    )
    assert response.status_code == 413
    assert (await db.exec(select(Recording))).all() == []
    assert list(tmp_path.iterdir()) == []
    transcribe.assert_not_called()


@pytest.mark.anyio
async def test_transcription_failure_keeps_private_audio_and_metadata(
    client, db, signed_in, tmp_path, monkeypatch
):
    monkeypatch.setattr(recording_files, "RECORDINGS_DIR", tmp_path)
    monkeypatch.setattr(recordings, "transcribe", AsyncMock(side_effect=ProviderError("인식 실패")))
    response = await client.post(
        "/api/interview/recording",
        files={"audio": ("voice.webm", b"audio", "audio/webm;codecs=opus")},
        data={"interview_id": "i", "question_index": "0", "duration": "3", "question": "질문"},
    )
    assert response.status_code == 502 and response.json() == {"detail": "인식 실패"}
    item = (await db.exec(select(Recording))).one()
    path = tmp_path / item.filename
    assert item.user_id == signed_in.id and item.content_type == "audio/webm"
    assert path.read_bytes() == b"audio"
    assert path.stat().st_mode & 0o777 == 0o600
    assert (item.question, item.transcript) == ("질문", None)


@pytest.mark.anyio
async def test_transcript_persists_before_planner_creation(
    client, db, signed_in, tmp_path, monkeypatch
):
    monkeypatch.setattr(recording_files, "RECORDINGS_DIR", tmp_path)
    monkeypatch.setattr(recordings, "transcribe", AsyncMock(return_value="나의 답변"))
    response = await client.post(
        "/api/interview/recording",
        files={"audio": ("voice.webm", b"audio", "audio/webm")},
        data={"interview_id": "i", "question_index": "0", "duration": "3", "question": "질문"},
    )
    item = (await db.exec(select(Recording))).one()
    assert response.json() == {"recording_id": item.id, "text": "나의 답변"}
    assert (item.question, item.transcript) == ("질문", "나의 답변")
    assert (tmp_path / item.filename).read_bytes() == b"audio"
    body = {
        "interview_id": "i",
        "answers": [{"question": "질문", "answer": "다른 답변", "recording_id": item.id}],
    }
    assert (await client.post("/api/interview/question", json=body)).status_code == 400
