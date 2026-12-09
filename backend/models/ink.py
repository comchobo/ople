import re
from typing import cast

from sqlalchemy import UniqueConstraint, select
from sqlalchemy.orm import InstrumentedAttribute, object_session, selectinload
from sqlmodel import Field, Relationship, SQLModel, col

from utils.ids import uid


class Stroke(SQLModel, table=True):
    __table_args__ = (UniqueConstraint("plan_id", "erased", "position"),)
    id: str = Field(default_factory=uid, primary_key=True)
    plan_id: str = Field(foreign_key="planrow.id", ondelete="CASCADE")
    erased: bool
    position: int
    block: str | None = None
    # Anchor IDs can outlive deleted pieces; retain the original scoped target.
    piece_id: str | None = None
    piece_edge: str | None = None
    piece_field: str | None = None
    top: float | None = None
    points: list["StrokePoint"] = Relationship(
        cascade_delete=True,
        sa_relationship_kwargs={"order_by": "StrokePoint.position"},
    )

    @classmethod
    def from_ink(cls, plan_id, ink, existing, previous):
        rows = []
        by_position = {(row.erased, row.position): row for row in existing}
        changed = []
        for row in existing:
            key = "erased_draft" if row.erased else "strokes"
            old = previous.get(key, [])[row.position]
            entries = ink.get(key, [])
            if row.position >= len(entries) or entries[row.position] != old:
                changed.append(row.id)
        if changed and (session := object_session(existing[0])) is not None:
            session.scalars(
                select(cls)
                .where(col(cls.id).in_(changed))
                .options(selectinload(cast(InstrumentedAttribute, cls.points)))
            ).all()
        anchors = ink.get("anchors")
        for erased, paths in ((False, ink.get("strokes", [])), (True, ink.get("erased_draft", []))):
            for i, entry in enumerate(paths):
                anchor = (
                    {"block": entry["block"]}
                    if erased
                    else ((anchors[i] if anchors else None) or {})
                )
                row = by_position.get((erased, i)) or cls(
                    plan_id=plan_id, erased=erased, position=i
                )
                block = anchor.get("block")
                match = (
                    re.fullmatch(r"piece:([^:]+):(.+):([^:]+)", block, re.DOTALL) if block else None
                )
                row.block = None if match else block
                row.piece_edge, row.piece_id, row.piece_field = (
                    match.groups() if match else (None, None, None)
                )
                row.top = anchor.get("top")
                path = entry["path"] if erased else entry
                prior_paths = previous.get("erased_draft" if erased else "strokes", [])
                prior = prior_paths[i] if i < len(prior_paths) else None
                if path != (prior["path"] if erased and prior else prior):
                    row.points = [StrokePoint(position=j, **point) for j, point in enumerate(path)]
                rows.append(row)
        return rows

    @staticmethod
    def paths(rows):
        # Project persisted coordinates directly. A supported plan contains up to
        # 24,000 points; they need not enter the identity map to render the plan.
        paths = {}
        unloaded = []
        for row in rows:
            if "points" in row.__dict__:
                paths[row.id] = [dict(x=p.x, y=p.y, pressure=p.pressure) for p in row.points]
            else:
                paths[row.id] = []
                unloaded.append(row.id)
        if unloaded and (session := object_session(rows[0])) is not None:
            query = (
                select(
                    col(StrokePoint.stroke_id),
                    col(StrokePoint.x),
                    col(StrokePoint.y),
                    col(StrokePoint.pressure),
                )
                .where(col(StrokePoint.stroke_id).in_(unloaded))
                .order_by(col(StrokePoint.stroke_id), col(StrokePoint.position))
            )
            for stroke_id, x, y, pressure in session.execute(
                query.execution_options(yield_per=2048)
            ):
                paths[stroke_id].append(dict(x=x, y=y, pressure=pressure))
        return paths

    @staticmethod
    def to_ink(rows, has_anchors, paths=None):
        ink = {"strokes": [], "erased_draft": []}
        if has_anchors:
            ink["anchors"] = []
        if paths is None:
            paths = Stroke.paths(rows)
        for row in rows:
            path = paths[row.id]
            block = (
                f"piece:{row.piece_edge}:{row.piece_id}:{row.piece_field}"
                if row.piece_id is not None
                else row.block
            )
            if row.erased:
                ink["erased_draft"].append(dict(block=block, path=path))
            else:
                ink["strokes"].append(path)
                if has_anchors:
                    ink["anchors"].append(dict(block=block, top=row.top) if block else None)
        return ink


class StrokePoint(SQLModel, table=True):
    stroke_id: str = Field(primary_key=True, foreign_key="stroke.id", ondelete="CASCADE")
    position: int = Field(primary_key=True)
    x: float
    y: float
    pressure: float
