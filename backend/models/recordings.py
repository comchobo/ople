from datetime import datetime

from sqlmodel import Field, SQLModel

from utils.clock import now
from utils.ids import uid


class InterviewQuestion(SQLModel, table=True):
    user_id: str = Field(primary_key=True, foreign_key="user.id")
    interview_id: str = Field(primary_key=True)
    question_index: int = Field(primary_key=True)
    text: str


class Recording(SQLModel, table=True):
    id: str = Field(default_factory=uid, primary_key=True)
    user_id: str = Field(foreign_key="user.id", index=True)
    interview_id: str = Field(index=True)
    question_index: int
    filename: str
    content_type: str
    question: str | None = None
    transcript: str | None = None
    created_at: datetime = Field(default_factory=now)
