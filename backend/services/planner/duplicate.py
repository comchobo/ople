from copy import deepcopy

from fastapi import HTTPException
from sqlalchemy.exc import DBAPIError, IntegrityError, SQLAlchemyError
from sqlmodel import Session, select

from models.planners import Planner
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


def _rollback(db: Session):
    try:
        db.rollback()
    except SQLAlchemyError:
        # A broken connection cannot be reused. Cleanup does not settle a lost COMMIT.
        db.invalidate()


def duplicate_planner(db: Session, user_id: str, planner_id: str, name: str | None):
    try:
        # Hold a shared parent lock only while reading the multi-table snapshot.
        source = db.exec(
            select(Planner)
            .where(Planner.id == planner_id, Planner.user_id == user_id)
            .with_for_update(read=True)
            .execution_options(populate_existing=True)
        ).one_or_none()
        if source is None:
            raise HTTPException(404, "항목을 찾을 수 없습니다.")
        source_name, plans = source.name, deepcopy(source.plans)
        db.rollback()  # End the read-only snapshot before attempting the independent insert.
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
        db.add(copy)
        db.flush()
        response = copy.model_dump_json()
    except HTTPException:
        _rollback(db)
        raise
    except Exception as exc:
        _rollback(db)
        raise DuplicateFailed from exc

    try:
        db.commit()
    except Exception as exc:
        _rollback(db)
        if _commit_rejected(exc):
            raise DuplicateFailed from exc
        raise DuplicateOutcomeUnknown from exc
    return response
