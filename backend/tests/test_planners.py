from unittest.mock import AsyncMock

import pytest
from fastapi import HTTPException
from pydantic import ValidationError
from sqlmodel import select

from models.generations import Generation
from models.planners import Planner
from models.users import User
from schemas.planners import DraftPlans, Plans
from services.ownership import owned
from services.planner import generations


def test_schema_rejects_overflow_duplicate_ids_and_invalid_scores(plans_data):
    Plans.model_validate(plans_data)
    piece = plans_data["plans"][0]["pieces"][0]
    piece["start"] = 59
    with pytest.raises(ValidationError):
        Plans.model_validate(plans_data)
    piece["start"] = 0
    plans_data["plans"][0]["pieces"].append(piece.copy())
    with pytest.raises(ValidationError):
        Plans.model_validate(plans_data)
    plans_data["plans"][0]["pieces"].pop()
    plans_data["plans"][0]["scores"] = {"resources": 11}
    with pytest.raises(ValidationError):
        Plans.model_validate(plans_data)


def test_activity_count_has_no_unapproved_limit(plans_data):
    piece = plans_data["plans"][0]["pieces"][0]
    plans_data["plans"][0]["pieces"] = [{**piece, "id": f"activity-{i}"} for i in range(201)]
    assert len(Plans.model_validate(plans_data).plans[0].pieces) == 201


def test_generated_drafts_require_six_words_distinct_questions_and_timeline(plans_data):
    for plan in plans_data["plans"]:
        plan["title"] = "작은 실험으로 나에게 맞는 일을 찾는다"
        plan["questions"] = ["누구와 시작할까?", "무엇을 먼저 배울까?"]
        plan["pieces"].append(
            {
                "id": "life",
                "title": "친구와 작업실 열기",
                "category": "creative",
                "start": 51,
                "duration": 9,
            }
        )
    DraftPlans.model_validate(plans_data)
    plan = plans_data["plans"][0]
    for key, invalid in (
        ("title", "짧은 제목"),
        ("questions", ["한 질문", "두 번째", "두 번째"]),
        ("pieces", plan["pieces"][:1]),
    ):
        value, plan[key] = plan[key], invalid
        with pytest.raises(ValidationError):
            DraftPlans.model_validate(plans_data)
        plan[key] = value


@pytest.mark.anyio
async def test_ownership_is_enforced(db, plans_data):
    user = User(email="one@example.com", name="one")
    db.add(user)
    await db.commit()
    planner = Planner(user_id=user.id, name="계획", plans=plans_data["plans"])
    db.add(planner)
    await db.commit()
    assert (await owned(db, Planner, planner.id, user.id)).id == planner.id
    with pytest.raises(HTTPException) as denied:
        await owned(db, Planner, planner.id, "other")
    assert denied.value.status_code == 404


@pytest.mark.anyio
async def test_generation_failure_retry_and_idempotent_completion(
    db, database, monkeypatch, plans_data
):
    user = User(email="one@example.com", name="one")
    db.add(user)
    await db.commit()
    job = Generation(user_id=user.id, payload={"summary": "나의 이야기"})
    db.add(job)
    await db.commit()
    monkeypatch.setattr(generations, "engine", database)
    generator = AsyncMock(
        side_effect=[RuntimeError("provider failure"), Plans.model_validate(plans_data)]
    )
    monkeypatch.setattr(generations, "generate_plans", generator)
    failed = await generations.run_generation(job.id, user.id)
    assert failed.status == "failed"
    done = await generations.run_generation(job.id, user.id)
    assert done.status == "completed" and done.planner_id
    again = await generations.run_generation(job.id, user.id)
    assert again.planner_id == done.planner_id
    assert generator.call_count == 2
    assert len((await db.exec(select(Planner))).all()) == 1
    with pytest.raises(HTTPException):
        await generations.run_generation(job.id, "other")
