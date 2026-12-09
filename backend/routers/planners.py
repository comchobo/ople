from fastapi import APIRouter
from fastapi.responses import JSONResponse, Response

from models.planners import Planner
from routers.dependencies import DB, CurrentUser
from schemas.planners import (
    PlanEdits,
    PlannerDuplicate,
    PlannerFavorite,
    PlannerRename,
    PlannerUpdate,
    Reflection,
    ReflectionEdit,
)
from services.ownership import owned
from services.planner import planners
from services.planner.duplicate import DuplicateFailed, duplicate_planner

router = APIRouter(prefix="/planners")


@router.get("")
def list_planners(user: CurrentUser, db: DB):
    return planners.list_planners(db, user.id)


@router.post("/{planner_id}/duplicate", status_code=201, response_model=Planner)
def duplicate(planner_id: str, body: PlannerDuplicate, user: CurrentUser, db: DB):
    try:
        payload = duplicate_planner(db, user.id, planner_id, body.name)
    except DuplicateFailed as exc:
        return JSONResponse({"code": exc.code, "detail": exc.detail}, status_code=500)
    return Response(payload, media_type="application/json", status_code=201)


@router.put("/{planner_id}")
def update_planner(planner_id: str, body: PlannerUpdate, user: CurrentUser, db: DB):
    return planners.update_planner(db, user.id, planner_id, body)


@router.delete("/{planner_id}")
def delete_planner(planner_id: str, user: CurrentUser, db: DB):
    planners.delete_planner(db, user.id, planner_id)
    return {"ok": True}


@router.patch("/{planner_id}")
def rename(planner_id: str, body: PlannerRename, user: CurrentUser, db: DB):
    return planners.rename_planner(db, user.id, planner_id, body.name)


@router.patch("/{planner_id}/plans")
def edit_plans(planner_id: str, body: PlanEdits, user: CurrentUser, db: DB):
    return planners.edit_plans(db, user.id, planner_id, body)


@router.put("/{planner_id}/favorite", response_model=PlannerFavorite)
def set_favorite(planner_id: str, body: PlannerFavorite, user: CurrentUser, db: DB):
    return planners.set_favorite(db, user.id, planner_id, body.is_favorite)


@router.patch("/{planner_id}/reflection")
def edit_reflection(planner_id: str, body: ReflectionEdit, user: CurrentUser, db: DB):
    return planners.edit_reflection(db, user.id, planner_id, body)


@router.get("/{planner_id}/reflection", response_model=Reflection)
def read_reflection(planner_id: str, user: CurrentUser, db: DB):
    return owned(db, Planner, planner_id, user.id).reflection
