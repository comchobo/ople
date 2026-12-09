from datetime import datetime

from pydantic import computed_field
from sqlalchemy import CheckConstraint, UniqueConstraint
from sqlalchemy.orm import object_session
from sqlmodel import Field, Relationship, SQLModel

from models.ink import Stroke
from models.plan_kinds import KINDS
from utils.clock import now
from utils.ids import uid


class Planner(SQLModel, table=True):
    id: str = Field(default_factory=uid, primary_key=True)
    user_id: str = Field(foreign_key="user.id", index=True)
    name: str
    created_at: datetime = Field(default_factory=now)
    updated_at: datetime = Field(default_factory=now)
    plan_rows: list["PlanRow"] = Relationship(
        cascade_delete=True, sa_relationship_kwargs={"order_by": "PlanRow.slot"}
    )
    is_favorite: bool = Field(
        default=False, nullable=False, sa_column_kwargs={"server_default": "false"}
    )

    def __init__(self, *, plans=(), **data):
        super().__init__(**data)
        self.replace_plans(plans)

    @computed_field
    @property
    def plans(self) -> list[dict]:
        return [row.contents() for row in self.plan_rows]

    def replace_plans(self, plans):
        existing = {row.slot: row for row in self.plan_rows}
        rows = []
        for slot, plan in enumerate(plans):
            row = existing.get(slot) or PlanRow(
                planner_id=self.id, slot=slot, title=plan["title"], description=plan["description"]
            )
            row.apply_plan(plan, row.contents() if slot in existing else {})
            rows.append(row)
        self.plan_rows = rows


class PlanRow(SQLModel, table=True):
    __table_args__ = (
        UniqueConstraint("planner_id", "slot"),
        CheckConstraint("slot BETWEEN 0 AND 2"),
    )
    id: str = Field(default_factory=uid, primary_key=True)
    planner_id: str = Field(foreign_key="planner.id", ondelete="CASCADE")
    slot: int
    title: str
    description: str
    resources: int | None = None
    appeal: int | None = None
    confidence: int | None = None
    coherence: int | None = None
    has_questions: bool = False
    has_ink: bool = False
    has_anchors: bool = False
    pieces: list["PlanPiece"] = Relationship(
        cascade_delete=True,
        sa_relationship_kwargs={"order_by": "PlanPiece.position", "lazy": "selectin"},
    )
    questions: list["PlanQuestion"] = Relationship(
        cascade_delete=True,
        sa_relationship_kwargs={"order_by": "PlanQuestion.position", "lazy": "selectin"},
    )
    strokes: list[Stroke] = Relationship(
        cascade_delete=True,
        sa_relationship_kwargs={"order_by": "Stroke.position", "lazy": "selectin"},
    )

    def apply_plan(self, plan, previous):
        if plan["kind"] != KINDS[self.slot]:
            raise ValueError("Unexpected plan kind")
        ink = plan.get("ink")
        questions = plan.get("questions")
        self.title, self.description = plan["title"], plan["description"]
        for key in ("resources", "appeal", "confidence", "coherence"):
            setattr(self, key, plan.get("scores", {}).get(key))
        self.has_questions = questions is not None
        self.has_ink = ink is not None
        self.has_anchors = ink is not None and ink.get("anchors") is not None
        if plan["pieces"] != previous.get("pieces"):
            # Release both position and piece-ID keys before reordering.
            if self.pieces:
                self.pieces.clear()
                if (session := object_session(self)) is not None:
                    session.flush()
            self.pieces = [PlanPiece(position=i, **piece) for i, piece in enumerate(plan["pieces"])]
        if questions != previous.get("questions"):
            self.questions = [
                PlanQuestion(plan_id=self.id, position=i, text=q)
                for i, q in enumerate(questions or [])
            ]
        if ink != previous.get("ink"):
            self.strokes = Stroke.from_ink(
                self.id, ink or {}, self.strokes, previous.get("ink") or {}
            )

    def contents(self, paths=None):
        scores = {
            key: value
            for key in ("resources", "appeal", "confidence", "coherence")
            if (value := getattr(self, key)) is not None
        }
        plan: dict = dict(
            kind=KINDS[self.slot],
            title=self.title,
            description=self.description,
            scores=scores,
            pieces=[p.model_dump(exclude={"plan_id", "position"}) for p in self.pieces],
        )
        if self.has_questions:
            plan["questions"] = [q.text for q in self.questions]
        if self.has_ink:
            plan["ink"] = Stroke.to_ink(self.strokes, self.has_anchors, paths)
        return plan


class PlanPiece(SQLModel, table=True):
    __table_args__ = (UniqueConstraint("plan_id", "position"),)
    plan_id: str = Field(primary_key=True, foreign_key="planrow.id", ondelete="CASCADE")
    id: str = Field(primary_key=True)
    position: int
    title: str
    description: str = ""
    category: str
    start: int
    duration: int


class PlanQuestion(SQLModel, table=True):
    plan_id: str = Field(primary_key=True, foreign_key="planrow.id", ondelete="CASCADE")
    position: int = Field(primary_key=True)
    text: str
