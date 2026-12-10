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
)
from services.planner import planners
from services.planner.duplicate import DuplicateFailed, duplicate_planner

router = APIRouter(prefix="/planners")


@router.get("", response_model=list[Planner])
async def list_planners(user: CurrentUser, db: DB):
    return Response(await planners.list_planners(db, user.id), media_type="application/json")


@router.post("/{planner_id}/duplicate", status_code=201, response_model=Planner)
async def duplicate(planner_id: str, body: PlannerDuplicate, user: CurrentUser, db: DB):
    try:
        payload = await duplicate_planner(db, user.id, planner_id, body.name)
    except DuplicateFailed as exc:
        return JSONResponse({"code": exc.code, "detail": exc.detail}, status_code=500)
    return Response(payload, media_type="application/json", status_code=201)


@router.put("/{planner_id}", response_model=Planner)
async def update_planner(planner_id: str, body: PlannerUpdate, user: CurrentUser, db: DB):
    payload = await planners.update_planner(db, user.id, planner_id, body)
    return Response(payload, media_type="application/json")


@router.delete("/{planner_id}")
async def delete_planner(planner_id: str, user: CurrentUser, db: DB):
    await planners.delete_planner(db, user.id, planner_id)
    return {"ok": True}


@router.patch("/{planner_id}")
async def rename(planner_id: str, body: PlannerRename, user: CurrentUser, db: DB):
    return await planners.rename_planner(db, user.id, planner_id, body.name)


@router.patch("/{planner_id}/plans", response_model=Planner)
async def edit_plans(planner_id: str, body: PlanEdits, user: CurrentUser, db: DB):
    payload = await planners.edit_plans(db, user.id, planner_id, body)
    return Response(payload, media_type="application/json")


@router.put("/{planner_id}/favorite", response_model=PlannerFavorite)
async def set_favorite(planner_id: str, body: PlannerFavorite, user: CurrentUser, db: DB):
    return await planners.set_favorite(db, user.id, planner_id, body.is_favorite)
