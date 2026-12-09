from unittest.mock import Mock
from uuid import uuid4

import pytest
from sqlmodel import select

from models.generations import Generation
from models.planners import Planner
from models.recordings import Recording
from models.users import User
from schemas.planners import Plans
from services.auth import sessions
from services.planner import generations


@pytest.fixture
def completed_interview(db, signed_in):
    answers = []
    for index in range(10):
        item = Recording(
            user_id=signed_in.id,
            interview_id="interview",
            question_index=index,
            filename=f"{index}.webm",
            content_type="audio/webm",
            question=f"질문 {index}",
            transcript=f"답변 {index}",
        )
        db.add(item)
        db.flush()
        answers.append(
            {"question": f"질문 {index}", "answer": f"답변 {index}", "recording_id": item.id}
        )
    db.commit()
    return {"interview_id": "interview", "answers": answers, "summary": "나의 이야기"}


def test_generation_creation_run_retry_and_user_isolation(
    client, db, database, signed_in, completed_interview, monkeypatch, plans_data
):
    monkeypatch.setattr(generations, "engine", database)
    generator = Mock(side_effect=[RuntimeError("unavailable"), Plans.model_validate(plans_data)])
    monkeypatch.setattr(generations, "generate_plans", generator)
    job_id = str(uuid4())
    url = f"/api/generations/{job_id}"
    assert client.post("/api/generations/not-a-uuid", json=completed_interview).status_code == 400
    created = client.post(url, json=completed_interview)
    assert created.status_code == 200
    assert set(created.json()) == {"id", "status", "planner_id", "error", "created_at"}
    assert created.json()["status"] == "pending"
    assert client.post(url, json=completed_interview).json() == created.json()
    assert len(db.exec(select(Generation)).all()) == 1
    assert client.get("/api/generations").json() == [created.json()]
    failed = client.post(url + "/run").json()
    assert failed["status"] == "failed" and failed["error"]
    completed = client.post(url + "/run").json()
    assert completed["status"] == "completed" and completed["planner_id"]
    assert client.post(url + "/run").json() == completed
    assert generator.call_count == 2
    assert len(db.exec(select(Planner)).all()) == 1

    path = f"/api/planners/{completed['planner_id']}"
    plans = client.get("/api/planners").json()[0]["plans"]
    assert [p["kind"] for p in plans] == ["continuation", "alternative", "wildcard"]
    assert all(p["template_version"] == 1 and p["scores"] == {} for p in plans)
    edit = {"index": 0, "previous": plans[0], "value": {**plans[0], "questions": [], "title": ""}}
    assert client.patch(path + "/plans", json={"edits": [edit]}).is_success
    reflection = {"scene": "동네에서 수업 열기", "experiment": "친구와 한 번 연습하기"}
    assert client.patch(path + "/reflection", json={"previous": {}, "value": reflection}).is_success
    assert client.patch(path + "/reflection", json={"previous": {}, "value": {}}).status_code == 409
    assert client.get(path + "/reflection").json() == reflection
    copy = client.post(path + "/duplicate", json={}).json()
    assert copy["reflection"] == reflection and copy["plans"][0]["title"] == ""

    other = User(email="other@example.com", name="다른 사용자")
    db.add(other)
    db.commit()
    client.cookies.set("ople_session", sessions.create_session(db, other))
    assert client.get("/api/generations").json() == []
    assert client.patch(path + "/reflection", json={"previous": {}, "value": {}}).status_code == 404
    assert client.post(url, json=completed_interview).status_code == 404
    assert client.post(url + "/run").status_code == 404
    assert generator.call_count == 2


def test_generation_rejects_mismatched_recording_without_creating_job(
    client, db, completed_interview
):
    completed_interview["answers"][0]["recording_id"] = completed_interview["answers"][1][
        "recording_id"
    ]
    response = client.post(f"/api/generations/{uuid4()}", json=completed_interview)
    assert response.status_code == 400
    assert response.json() == {"detail": "인터뷰 녹음 정보가 올바르지 않습니다."}
    assert db.exec(select(Generation)).all() == []


def test_completed_answers_start_generation_without_exposing_or_requiring_summary(
    client, database, completed_interview, monkeypatch, plans_data
):
    monkeypatch.setattr(generations, "engine", database)
    generator = Mock(return_value=Plans.model_validate(plans_data))
    monkeypatch.setattr(generations, "generate_plans", generator)
    completed_interview.pop("summary")
    url = f"/api/generations/{uuid4()}"
    created = client.post(url, json=completed_interview)
    assert created.json()["status"] == "pending"
    finished = client.get("/api/generations").json()[0]
    assert finished["status"] == "completed" and finished["planner_id"]
    assert "answers" not in finished and "summary" not in finished
    assert client.post(url, json=completed_interview).json() == finished
    generator.assert_called_once_with(completed_interview)


def test_tenth_upload_persists_generation_without_another_client_request(
    client, database, completed_interview, monkeypatch, plans_data, tmp_path
):
    from services.recording import storage, uploads

    monkeypatch.setattr(storage, "RECORDINGS_DIR", tmp_path)
    monkeypatch.setattr(uploads, "transcribe", Mock(return_value="마지막 답변"))
    monkeypatch.setattr(generations, "engine", database)
    generator = Mock(return_value=Plans.model_validate(plans_data))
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
        response = client.post(
            "/api/interview/recording",
            data=data,
            files={"audio": ("answer.webm", b"audio", "audio/webm")},
        )
        assert response.is_success, response.text
        assert response.json()["job"]["status"] == expected
    generator.assert_called_once()
    assert generator.call_args.args[0]["answers"][-1]["answer"] == "마지막 답변"
    assert client.get("/api/generations").json()[0]["id"] == job_id
