from itertools import batched
from typing import cast

from fastapi import HTTPException
from sqlalchemy import delete
from sqlalchemy.exc import DBAPIError, IntegrityError
from sqlalchemy.orm import InstrumentedAttribute, selectinload
from sqlmodel import Session, col, select

from models.ink import Stroke
from models.planners import Planner
from schemas.planners import KINDS, Plan, PlanEdits, PlannerUpdate
from services.ownership import owned
from utils.clock import now


def list_planners(db: Session, user_id: str):
    planners = db.exec(
        select(Planner)
        .options(selectinload(cast(InstrumentedAttribute, Planner.plan_rows)))
        .where(Planner.user_id == user_id)
        .order_by(col(Planner.created_at).desc())
        .with_for_update(read=True)
    ).all()
    paths = {}
    strokes = (s for p in planners for r in p.plan_rows for s in r.strokes)
    for batch in batched(strokes, 1000, strict=False):
        paths.update(Stroke.paths(batch))
    return [
        p.model_dump(mode="json", exclude={"plans"})
        | {"plans": [r.contents(paths) for r in p.plan_rows]}
        for p in planners
    ]


def update_planner(db: Session, user_id: str, planner_id: str, body: PlannerUpdate):
    planner = locked_planner(db, user_id, planner_id)
    planner.name = body.name
    plans = body.model_dump(exclude_none=True)["plans"]
    planner.replace_plans(plans)
    planner.updated_at = now()
    return commit_snapshot(db, planner, plans)


def commit_snapshot(db: Session, planner: Planner, plans):
    db.flush()
    snapshot = planner.model_dump(mode="json", exclude={"plans"}) | {"plans": plans}
    db.commit()
    return snapshot


def delete_planner(db: Session, user_id: str, planner_id: str):
    deleted = (
        db.connection()
        .execute(
            delete(Planner)
            .where(col(Planner.id) == planner_id, col(Planner.user_id) == user_id)
            .returning(col(Planner.id))
        )
        .scalar_one_or_none()
    )
    if deleted is None:
        raise HTTPException(404, "항목을 찾을 수 없습니다.")
    db.commit()


def rename_planner(db: Session, user_id: str, planner_id: str, name: str):
    planner = owned(db, Planner, planner_id, user_id)
    planner.name = name
    planner.updated_at = now()
    db.commit()
    return {"name": planner.name}


def locked_planner(db: Session, user_id: str, planner_id: str):
    planner = db.exec(
        select(Planner)
        .where(Planner.id == planner_id, Planner.user_id == user_id)
        .with_for_update()
    ).first()
    if planner is None:
        raise HTTPException(404, "항목을 찾을 수 없습니다.")
    return planner


def edit_plans(db: Session, user_id: str, planner_id: str, body: PlanEdits):
    planner = locked_planner(db, user_id, planner_id)
    plans = list(planner.plans)
    for edit in body.edits:
        if edit.value.kind != KINDS[edit.index] or edit.index >= len(plans):
            raise HTTPException(422, "플랜 순서가 올바르지 않습니다.")
        current = Plan.model_validate(plans[edit.index])
        if current not in (edit.previous, edit.value):
            raise HTTPException(409, "다른 곳에서 플랜을 수정했어요. 최신 플랜을 확인해 주세요.")
        value = edit.value.model_dump(exclude_none=True)
        planner.plan_rows[edit.index].apply_plan(value, plans[edit.index])
        plans[edit.index] = value
    planner.updated_at = now()
    return commit_snapshot(db, planner, plans)


def set_favorite(db: Session, user_id: str, planner_id: str, is_favorite: bool):
    planner = owned(db, Planner, planner_id, user_id)
    planner.is_favorite = is_favorite
    try:
        db.commit()
    except DBAPIError as exc:
        sqlstate = getattr(exc.orig, "sqlstate", None)
        if not isinstance(exc, IntegrityError) and sqlstate not in {"40001", "40P01"}:
            raise
        db.rollback()
        raise HTTPException(500, "favorite_not_saved") from exc
    return {"is_favorite": planner.is_favorite}
