import json
from typing import cast

from fastapi import HTTPException
from sqlalchemy import select as select_columns
from sqlalchemy import update
from sqlalchemy.exc import DBAPIError, IntegrityError
from sqlalchemy.orm import defer
from sqlalchemy.orm.attributes import QueryableAttribute
from sqlmodel import col, select
from sqlmodel.ext.asyncio.session import AsyncSession

from models.planners import Planner
from schemas.planners import KINDS, Plan, PlanEdits, PlannerUpdate
from services.planner.plan_data import bind_plans, plan_text, process_plans
from utils.clock import now


def _planner_rows(user_id: str):
    return select_columns(
        col(Planner.id),
        col(Planner.user_id),
        col(Planner.name),
        col(Planner.created_at),
        col(Planner.updated_at),
        col(Planner.is_favorite),
        plan_text,
    ).where(col(Planner.user_id) == user_id)


def _serialize_planner(row):
    data = dict(row._mapping)
    data["plans"] = json.loads(data["plans"])
    return Planner(**data).model_dump_json()


def _serialize_listing(rows):
    return ("[" + ",".join(_serialize_planner(row) for row in rows) + "]").encode()


async def list_planners(db: AsyncSession, user_id: str):
    connection = await db.connection()
    rows = (
        await connection.execute(_planner_rows(user_id).order_by(col(Planner.created_at).desc()))
    ).all()
    await db.commit()
    return await process_plans(_serialize_listing, rows)


async def _owned_metadata(db: AsyncSession, user_id: str, planner_id: str) -> Planner:
    planner = (
        await db.exec(
            select(Planner)
            .options(defer(cast(QueryableAttribute, col(Planner.plans)), raiseload=True))
            .where(Planner.id == planner_id, Planner.user_id == user_id)
        )
    ).one_or_none()
    if planner is None:
        raise HTTPException(404, "항목을 찾을 수 없습니다.")
    return planner


def _prepare_save(row, plans, name: str):
    data = dict(row._mapping)
    timestamp = now()
    data.update(plans=plans, name=name, updated_at=timestamp)
    payload = Planner(**data).model_dump_json().encode()
    return json.dumps(plans, ensure_ascii=False), timestamp, payload


async def _save_plans(db: AsyncSession, planner_id: str, name: str, prepared):
    encoded, timestamp, payload = prepared
    await db.exec(
        update(Planner)
        .where(col(Planner.id) == planner_id)
        .values(name=name, plans=bind_plans(db, encoded), updated_at=timestamp)
        .execution_options(synchronize_session=False)
    )
    await db.commit()
    return payload


def _prepare_replacement(row, body: PlannerUpdate):
    return _prepare_save(row, body.model_dump(exclude_none=True)["plans"], body.name)


async def update_planner(db: AsyncSession, user_id: str, planner_id: str, body: PlannerUpdate):
    row = await _locked_planner(db, user_id, planner_id)
    prepared = await process_plans(_prepare_replacement, row, body)
    return await _save_plans(db, planner_id, body.name, prepared)


async def delete_planner(db: AsyncSession, user_id: str, planner_id: str):
    await db.delete(await _owned_metadata(db, user_id, planner_id))
    await db.commit()


async def rename_planner(db: AsyncSession, user_id: str, planner_id: str, name: str):
    planner = await _owned_metadata(db, user_id, planner_id)
    planner.name = name
    planner.updated_at = now()
    await db.commit()
    return {"name": planner.name}


async def _locked_planner(db: AsyncSession, user_id: str, planner_id: str):
    connection = await db.connection()
    row = (
        await connection.execute(
            _planner_rows(user_id).where(col(Planner.id) == planner_id).with_for_update()
        )
    ).one_or_none()
    if row is None:
        raise HTTPException(404, "항목을 찾을 수 없습니다.")
    return row


def _prepare_edits(row, body: PlanEdits):
    plans = json.loads(row.plans)
    for edit in body.edits:
        if edit.value.kind != KINDS[edit.index] or edit.index >= len(plans):
            raise HTTPException(422, "플랜 순서가 올바르지 않습니다.")
        current = Plan.model_validate(plans[edit.index])
        if current not in (edit.previous, edit.value):
            raise HTTPException(409, "다른 곳에서 플랜을 수정했어요. 최신 플랜을 확인해 주세요.")
        plans[edit.index] = edit.value.model_dump(exclude_none=True)
    return _prepare_save(row, plans, row.name)


async def edit_plans(db: AsyncSession, user_id: str, planner_id: str, body: PlanEdits):
    row = await _locked_planner(db, user_id, planner_id)
    prepared = await process_plans(_prepare_edits, row, body)
    return await _save_plans(db, planner_id, row.name, prepared)


async def set_favorite(db: AsyncSession, user_id: str, planner_id: str, is_favorite: bool):
    planner = await _owned_metadata(db, user_id, planner_id)
    planner.is_favorite = is_favorite
    try:
        await db.commit()
    except DBAPIError as exc:
        sqlstate = getattr(exc.orig, "sqlstate", None)
        if not isinstance(exc, IntegrityError) and sqlstate not in {"40001", "40P01"}:
            raise
        await db.rollback()
        raise HTTPException(500, "favorite_not_saved") from exc
    return {"is_favorite": planner.is_favorite}
