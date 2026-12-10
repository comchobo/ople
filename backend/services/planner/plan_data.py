from collections.abc import Callable
from functools import partial

from anyio import CapacityLimiter, to_thread
from sqlalchemy import Text, cast, func, literal
from sqlalchemy.dialects.postgresql import JSONB
from sqlmodel import col
from sqlmodel.ext.asyncio.session import AsyncSession

from models.planners import Planner

plan_text = cast(col(Planner.plans), Text).label("plans")
_plan_workers = CapacityLimiter(4)


async def process_plans[T, **P](work: Callable[P, T], *args: P.args, **kwargs: P.kwargs) -> T:
    return await to_thread.run_sync(partial(work, *args, **kwargs), limiter=_plan_workers)


def bind_plans(db: AsyncSession, encoded: str):
    # Keep large JSON values as text at the driver boundary.
    text = literal(encoded, type_=Text)
    return cast(text, JSONB) if db.get_bind().dialect.name == "postgresql" else func.json(text)
