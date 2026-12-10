from typing import Annotated, Literal

from pydantic import Field, StringConstraints, model_validator

from schemas.common import StrictModel

Title = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=100)]
Text = Annotated[str, StringConstraints(max_length=2000)]


class Piece(StrictModel):
    id: str = Field(min_length=1, max_length=100)
    title: Title
    description: Text = ""
    category: Literal["work", "creative", "relation", "rest"]
    start: int = Field(ge=0, le=59, strict=True)
    duration: int = Field(ge=1, le=60, strict=True)

    @model_validator(mode="after")
    def within_horizon(self):
        if self.start + self.duration > 60:
            raise ValueError("활동은 60개월 안에 있어야 합니다.")
        return self


class Scores(StrictModel):
    resources: int | None = Field(default=None, ge=0, le=10, strict=True)
    appeal: int | None = Field(default=None, ge=0, le=10, strict=True)
    confidence: int | None = Field(default=None, ge=0, le=10, strict=True)
    coherence: int | None = Field(default=None, ge=0, le=10, strict=True)


KINDS = ["현재 방향을 발전시키는 계획", "다른 방향을 탐색하는 계획", "원하는 삶에서 출발하는 계획"]


class InkPoint(StrictModel):
    x: float = Field(ge=0, le=800)
    y: float = Field(ge=-100000, le=100000)
    pressure: float = Field(ge=0, le=1)


InkStroke = Annotated[list[InkPoint], Field(min_length=1, max_length=2048)]


class DraftErase(StrictModel):
    block: str = Field(min_length=1, max_length=350)
    path: InkStroke


class StrokeAnchor(StrictModel):
    block: str = Field(min_length=1, max_length=350)
    top: float = Field(ge=0, le=100000)


class LegacyInk(StrictModel):
    layout: Literal[1, 2] | None = None
    strokes: list[InkStroke] = Field(default_factory=list, max_length=500)
    erased_draft: list[DraftErase] = Field(default_factory=list, max_length=500)
    anchors: list[StrokeAnchor | None] | None = Field(default=None, max_length=500)

    @model_validator(mode="after")
    def limit_points(self):
        if self.anchors is not None and len(self.anchors) != len(self.strokes):
            raise ValueError("획과 위치 정보의 수가 일치하지 않습니다.")
        if sum(map(len, self.strokes)) + sum(len(item.path) for item in self.erased_draft) > 24000:
            raise ValueError("펜 편집의 저장 공간을 초과했습니다.")
        return self


class InkLettering(StrictModel):
    text: str = Field(min_length=1, max_length=300)
    style: Literal["title", "body", "label"]
    x: float = Field(ge=0, le=800)
    y: float = Field(ge=0, le=100000)


class PlanInk(StrictModel):
    layout: Literal[3]
    strokes: list[InkStroke] = Field(max_length=10000)
    lettering: list[InkLettering] | None = Field(default=None, max_length=24000)
    timelineTop: float = Field(ge=0, le=100000)
    timelineBottom: float = Field(ge=0, le=100000)
    questionRules: list[Annotated[float, Field(ge=0, le=100000)]] = Field(
        min_length=3, max_length=3
    )

    @model_validator(mode="after")
    def valid_sheet(self):
        if sum(map(len, self.strokes)) > 64000:
            raise ValueError("펜 편집의 저장 공간을 초과했습니다.")
        positions = [self.timelineTop, self.timelineBottom, *self.questionRules]
        if positions != sorted(positions):
            raise ValueError("양식의 위치가 올바르지 않습니다.")
        return self


class Plan(StrictModel):
    kind: Title
    title: Title
    description: Text
    scores: Scores = Field(default_factory=Scores)
    pieces: list[Piece]
    questions: (
        list[Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=300)]]
        | None
    ) = Field(default=None, max_length=3)
    ink: PlanInk | LegacyInk | None = None

    @model_validator(mode="after")
    def valid_contents(self):
        ids = [p.id for p in self.pieces]
        if len(ids) != len(set(ids)):
            raise ValueError("활동 ID가 중복되었습니다.")
        return self


class PlanSet[P: Plan](StrictModel):
    plans: list[P] = Field(min_length=3, max_length=3)

    @model_validator(mode="after")
    def kinds(self):
        if [p.kind for p in self.plans] != KINDS:
            raise ValueError("A/B/C 플랜 유형과 순서를 유지해야 합니다.")
        return self


class DraftPlan(Plan):
    @model_validator(mode="after")
    def valid_draft(self):
        if len(self.title.split()) != 6:
            raise ValueError("제목은 띄어쓰기 기준 여섯 어절이어야 합니다.")
        if not self.questions or not 2 <= len(set(self.questions)) == len(self.questions) <= 3:
            raise ValueError("서로 다른 탐색 질문이 두세 개 필요합니다.")
        if {piece.category == "work" for piece in self.pieces} != {True, False}:
            raise ValueError("타임라인에 일과 개인 생활의 기록이 모두 필요합니다.")
        if not any(p.start == 0 for p in self.pieces) or not any(
            p.start + p.duration == 60 for p in self.pieces
        ):
            raise ValueError("타임라인에는 지금과 5년 뒤의 기록이 필요합니다.")
        return self


class DraftPlans(PlanSet[DraftPlan]):
    pass


class Plans(PlanSet[Plan]):
    pass


class PlannerUpdate(Plans):
    name: Title


class PlannerRename(StrictModel):
    name: Title


class PlanEdit(StrictModel):
    index: int = Field(ge=0, le=2, strict=True)
    previous: Plan
    value: Plan


class PlanEdits(StrictModel):
    edits: list[PlanEdit] = Field(min_length=1, max_length=3)


class PlannerDuplicate(StrictModel):
    name: Annotated[str, StringConstraints(strip_whitespace=True, max_length=100)] | None = None


class PlannerFavorite(StrictModel):
    is_favorite: bool = Field(strict=True)
