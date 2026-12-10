from unittest.mock import AsyncMock

import pytest

from models.planners import Planner
from models.recordings import Recording
from services.auth import google, sessions


async def authenticated(client, db):
    user = await google.google_user(db, "google", "hello@example.com", "이름")
    client.cookies.set("ople_session", await sessions.create_session(db, user))
    return user


@pytest.mark.anyio
async def test_auth_and_csrf_boundary(client):
    assert (await client.get("/api/planners")).status_code == 401
    assert (
        await client.post(
            "/api/auth/login",
            headers={"Origin": "https://other.test"},
            json={"email": "x@example.com", "password": "password"},
        )
    ).status_code == 403


@pytest.mark.anyio
async def test_planner_save_delete_and_user_isolation(client, db, plans_data):
    user = await authenticated(client, db)
    planner = Planner(user_id=user.id, name="계획", plans=plans_data["plans"])
    db.add(planner)
    await db.commit()
    result = await client.put(f"/api/planners/{planner.id}", json={"name": "수정", **plans_data})
    assert result.status_code == 200 and result.json()["name"] == "수정"
    assert len((await client.get("/api/planners")).json()) == 1
    other = await google.google_user(db, "other", "other@example.com", "다른 사용자")
    client.cookies.set("ople_session", await sessions.create_session(db, other))
    assert (
        await client.put(f"/api/planners/{planner.id}", json={"name": "침입", **plans_data})
    ).status_code == 404
    assert (await client.delete(f"/api/planners/{planner.id}")).status_code == 404
    client.cookies.set("ople_session", await sessions.create_session(db, user))
    assert (await client.delete(f"/api/planners/{planner.id}")).status_code == 200


@pytest.mark.anyio
async def test_erased_ink_stays_empty_on_reopen_and_duplicate(client, db, signed_in, plans_data):
    planner = Planner(user_id=signed_in.id, name="계획", plans=plans_data["plans"])
    db.add(planner)
    await db.commit()
    path = f"/api/planners/{planner.id}"
    previous = planner.plans[0]
    sheet = {
        "layout": 3,
        "timelineTop": 146,
        "timelineBottom": 400,
        "questionRules": [490, 530, 570],
    }
    for strokes in ([[{"x": 65, "y": 490, "pressure": 0.5}]], []):
        value = {**previous, "ink": {**sheet, "strokes": strokes}}
        edit = {"index": 0, "previous": previous, "value": value}
        assert (await client.patch(path + "/plans", json={"edits": [edit]})).status_code == 200
        previous = value
    listing = await client.get("/api/planners")
    assert listing.json()[0]["plans"][0]["ink"] == previous["ink"]
    duplicate = await client.post(path + "/duplicate", json={})
    assert duplicate.json()["plans"][0]["ink"] == previous["ink"]


@pytest.mark.anyio
async def test_audio_is_retained_and_only_metadata_returned(client, db, monkeypatch, tmp_path):
    from services.recording import storage as recording_files
    from services.recording import uploads as recordings

    user = await authenticated(client, db)
    monkeypatch.setattr(recording_files, "RECORDINGS_DIR", tmp_path)
    monkeypatch.setattr(recordings, "transcribe", AsyncMock(return_value="응답입니다"))
    response = await client.post(
        "/api/interview/recording",
        files={"audio": ("voice.webm", b"audio", "audio/webm")},
        data={"interview_id": "i", "question_index": "0", "duration": "3", "question": "질문"},
    )
    assert response.status_code == 200
    recording = await db.get(Recording, response.json()["recording_id"])
    assert recording.user_id == user.id
    assert (tmp_path / recording.filename).read_bytes() == b"audio"
    assert "filename" not in response.json()
    assert (
        await client.post(
            "/api/interview/recording",
            files={"audio": ("x", b"audio", "text/html")},
            data={"interview_id": "i", "question_index": "0", "duration": "3", "question": "질문"},
        )
    ).status_code == 415
    assert (
        await client.post(
            "/api/interview/recording",
            files={"audio": ("x", b"audio", "audio/webm")},
            data={"interview_id": "i", "question_index": "0", "duration": "181"},
        )
    ).status_code == 422


@pytest.mark.anyio
async def test_favorite_is_owned_idempotent_and_independent_of_content(client, db, plans_data):
    user = await authenticated(client, db)
    planner = Planner(user_id=user.id, name="원래 이름", plans=plans_data["plans"])
    db.add(planner)
    await db.commit()
    path = f"/api/planners/{planner.id}"
    favorite = path + "/favorite"
    assert (await client.get("/api/planners")).json()[0]["is_favorite"] is False
    for _ in range(2):
        assert (await client.put(favorite, json={"is_favorite": True})).json() == {
            "is_favorite": True
        }
    original = (await client.get("/api/planners")).json()[0]
    assert (original["name"], original["plans"]) == ("원래 이름", plans_data["plans"])
    assert (await client.put(path, json={"name": "새 이름", **plans_data})).status_code == 200
    assert (await client.get("/api/planners")).json()[0]["is_favorite"] is True
    other = await google.google_user(db, "other", "other@example.com", "다른 사용자")
    client.cookies.set("ople_session", await sessions.create_session(db, other))
    assert (await client.put(favorite, json={"is_favorite": False})).status_code == 404
    client.cookies.clear()
    assert (await client.put(favorite, json={"is_favorite": False})).status_code == 401
    client.cookies.set("ople_session", await sessions.create_session(db, user))
    assert (await client.get("/api/planners")).json()[0]["is_favorite"] is True
    assert (await client.put(favorite, json={"is_favorite": False})).status_code == 200
    db.expire_all()
    saved = (await client.get("/api/planners")).json()[0]
    assert (saved["name"], saved["is_favorite"], saved["plans"]) == (
        "새 이름",
        False,
        plans_data["plans"],
    )
