from datetime import datetime

from sqlmodel import Field, Relationship, SQLModel

from utils.clock import now
from utils.ids import uid


class Generation(SQLModel, table=True):
    id: str = Field(default_factory=uid, primary_key=True)
    user_id: str = Field(foreign_key="user.id", index=True)
    status: str = "pending"
    interview_id: str | None = None
    summary: str | None = None
    recording_id: str | None = Field(default=None, foreign_key="recording.id")
    answers: list["GenerationAnswer"] = Relationship(
        cascade_delete=True, sa_relationship_kwargs={"order_by": "GenerationAnswer.position"}
    )
    # Historical output ID remains available even after the planner is deleted.
    planner_id: str | None = None
    error: str | None = None
    attempt: str | None = None
    created_at: datetime = Field(default_factory=now)
    updated_at: datetime = Field(default_factory=now)

    def request_payload(self):
        payload = {
            key: value
            for key in ("interview_id", "summary", "recording_id")
            if (value := getattr(self, key)) is not None
        }
        if self.answers:
            payload["answers"] = [
                a.model_dump(exclude={"generation_id", "position"}) for a in self.answers
            ]
        return payload


class GenerationAnswer(SQLModel, table=True):
    generation_id: str = Field(primary_key=True, foreign_key="generation.id", ondelete="CASCADE")
    position: int = Field(primary_key=True)
    recording_id: str = Field(foreign_key="recording.id")
    # Accepted request text is a snapshot (legacy recordings can lack transcripts).
    question: str
    answer: str
