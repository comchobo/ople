import json
from typing import cast

from fastapi import HTTPException
from sqlalchemy import insert
from sqlalchemy.exc import DBAPIError, IntegrityError, SQLAlchemyError
from sqlmodel import col, select
from sqlmodel.ext.asyncio.session import AsyncSession

from models.planners import Planner
from services.planner.plan_data import bind_plans, plan_text, process_plans
from utils.clock import now
from utils.ids import uid


class DuplicateFailed(Exception):
    code = "PLANNER_DUPLICATE_FAILED"
    detail = "플래너 사본을 저장하지 못했어요."


class DuplicateOutcomeUnknown(DuplicateFailed):
    code = "PLANNER_DUPLICATE_OUTCOME_UNKNOWN"
    detail = "복제 결과를 확인하려면 플래너 목록을 확인해 주세요."


def _commit_rejected(exc: Exception) -> bool:
    if isinstance(exc, IntegrityError):
        return True
    if not isinstance(exc, DBAPIError):
        return False
    state = getattr(exc.orig, "sqlstate", None)
    if not state or state.startswith("08") or state == "40003":
        return False
    # Constraint/rollback codes are explicit rejections. Deferred triggers can
    # also reject COMMIT with a server ErrorResponse and a custom SQLSTATE.
    return state.startswith(("23", "40")) or (
        getattr(getattr(exc.orig, "diag", None), "severity_nonlocalized", None) == "ERROR"
        and not exc.connection_invalidated
    )


async def _rollback(db: AsyncSession):
    try:
        await db.rollback()
    except SQLAlchemyError:
        # A broken connection cannot be reused. Cleanup does not settle a lost COMMIT.
        await db.invalidate()


def _prepare_copy(user_id: str, name: str | None, source_name: str, source_plans: str):
    plans = json.loads(source_plans)
    for plan in plans:
        ids = {}
        for piece in plan["pieces"]:
            old = piece["id"]
            piece["id"] = uid()
            ids[old] = piece["id"]
        ink = plan.get("ink") or {}
        for anchor in [*ink.get("erased_draft", []), *(ink.get("anchors") or [])]:
            if not anchor:
                continue
            block = anchor["block"]
            if block.startswith("piece:"):
                marker, sep, key = block.removeprefix("piece:").partition(":")
                old_id, field_sep, field = key.rpartition(":")
                if sep and field_sep and old_id in ids:
                    anchor["block"] = f"piece:{marker}:{ids[old_id]}:{field}"
    timestamp = now()
    suffix = "(사본)"
    copy = Planner(
        user_id=user_id,
        name=name or source_name[: 100 - len(suffix)] + suffix,
        plans=plans,
        created_at=timestamp,
        updated_at=timestamp,
        is_favorite=False,
    )
    return copy, json.dumps(plans, ensure_ascii=False)


def _serialize_copy(copy: Planner):
    return copy.model_dump_json().encode()


async def duplicate_planner(db: AsyncSession, user_id: str, planner_id: str, name: str | None):
    try:
        # Fetch and bind JSON as text so the driver doesn't run large codecs on the loop.
        source = (
            await db.exec(
                select(col(Planner.name), plan_text).where(
                    Planner.id == planner_id, Planner.user_id == user_id
                )
            )
        ).one_or_none()
        if source is None:
            raise HTTPException(404, "항목을 찾을 수 없습니다.")
        source_name, source_plans = source
        copy, encoded = await process_plans(
            _prepare_copy, user_id, name, source_name, cast(str, source_plans)
        )
        await db.exec(
            insert(Planner).values(
                **copy.model_dump(exclude={"plans"}), plans=bind_plans(db, encoded)
            )
        )
        response = await process_plans(_serialize_copy, copy)
    except HTTPException:
        await _rollback(db)
        raise
    except Exception as exc:
        await _rollback(db)
        raise DuplicateFailed from exc

    try:
        await db.commit()
    except Exception as exc:
        await _rollback(db)
        if _commit_rejected(exc):
            raise DuplicateFailed from exc
        raise DuplicateOutcomeUnknown from exc
    return response
