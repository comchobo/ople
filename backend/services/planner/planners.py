from fastapi import HTTPException
from sqlalchemy.exc import DBAPIError, IntegrityError
from sqlmodel import Session, col, select

from models.planners import Planner
from schemas.planners import Plan, PlanEdits, PlannerUpdate, Reflection, ReflectionEdit
from services.ownership import owned
from utils.clock import now


def list_planners(db: Session, user_id: str):
    return db.exec(
        select(Planner).where(Planner.user_id == user_id).order_by(col(Planner.created_at).desc())
    ).all()


def update_planner(db: Session, user_id: str, planner_id: str, body: PlannerUpdate):
    planner = owned(db, Planner, planner_id, user_id)
    if [(p.kind, p.template_version) for p in body.plans] != [
        (p["kind"], p.get("template_version")) for p in planner.plans
    ]:
        raise HTTPException(422, "플랜의 양식은 변경할 수 없습니다.")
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
        if edit.index >= len(plans):
            raise HTTPException(422, "플랜 순서가 올바르지 않습니다.")
        current = Plan.model_validate(plans[edit.index])
        if (edit.value.kind, edit.value.template_version) != (
            current.kind,
            current.template_version,
        ):
            raise HTTPException(422, "플랜의 양식은 변경할 수 없습니다.")
        if current not in (edit.previous, edit.value):
            raise HTTPException(409, "다른 곳에서 플랜을 수정했어요. 최신 플랜을 확인해 주세요.")
        plans[edit.index] = edit.value.model_dump(exclude_none=True)
    planner.plans = plans
    planner.updated_at = now()
    db.commit()
    return planner


def edit_reflection(db: Session, user_id: str, planner_id: str, body: ReflectionEdit):
    planner = db.exec(
        select(Planner)
        .where(Planner.id == planner_id, Planner.user_id == user_id)
        .with_for_update()
    ).first()
    if planner is None:
        raise HTTPException(404, "항목을 찾을 수 없습니다.")
    if Reflection.model_validate(planner.reflection) not in (body.previous, body.value):
        raise HTTPException(409, "다른 곳에서 회고를 수정했어요. 다시 열어 확인해 주세요.")
    planner.reflection = body.value.model_dump()
    planner.updated_at = now()
    db.commit()
    return body.value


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
