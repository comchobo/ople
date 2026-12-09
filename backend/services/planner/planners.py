from fastapi import HTTPException
from sqlalchemy.exc import DBAPIError, IntegrityError
from sqlmodel import Session, col, select

from models.planners import Planner
from schemas.planners import KINDS, Plan, PlanEdits, PlannerUpdate
from services.ownership import owned
from utils.clock import now


def list_planners(db: Session, user_id: str):
    return db.exec(
        select(Planner).where(Planner.user_id == user_id).order_by(col(Planner.created_at).desc())
    ).all()


def update_planner(db: Session, user_id: str, planner_id: str, body: PlannerUpdate):
    planner = owned(db, Planner, planner_id, user_id)
    planner.name, planner.plans = body.name, body.model_dump(exclude_none=True)["plans"]
    planner.updated_at = now()
    db.add(planner)
    db.commit()
    return planner


def delete_planner(db: Session, user_id: str, planner_id: str):
    db.delete(owned(db, Planner, planner_id, user_id))
    db.commit()


def rename_planner(db: Session, user_id: str, planner_id: str, name: str):
    planner = owned(db, Planner, planner_id, user_id)
    planner.name = name
    planner.updated_at = now()
    db.commit()
    return {"name": planner.name}


def edit_plans(db: Session, user_id: str, planner_id: str, body: PlanEdits):
    planner = db.exec(
        select(Planner)
        .where(Planner.id == planner_id, Planner.user_id == user_id)
        .with_for_update()
    ).first()
    if planner is None:
        raise HTTPException(404, "항목을 찾을 수 없습니다.")
    plans = list(planner.plans)
    for edit in body.edits:
        if edit.value.kind != KINDS[edit.index] or edit.index >= len(plans):
            raise HTTPException(422, "플랜 순서가 올바르지 않습니다.")
        current = Plan.model_validate(plans[edit.index])
        if current not in (edit.previous, edit.value):
            raise HTTPException(409, "다른 곳에서 플랜을 수정했어요. 최신 플랜을 확인해 주세요.")
        plans[edit.index] = edit.value.model_dump(exclude_none=True)
    planner.plans = plans
    planner.updated_at = now()
    db.commit()
    return planner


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
