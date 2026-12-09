from uuid import UUID

from fastapi import HTTPException
from sqlalchemy import update
from sqlalchemy.exc import IntegrityError
from sqlmodel import Session, col, select

from db import engine
from models.generations import Generation, GenerationAnswer
from models.planners import Planner
from models.recordings import Recording
from models.users import User
from schemas.generations import Generate
from schemas.interviews import Answer
from schemas.planners import KINDS, DraftPlans
from services.external.llm import llm_json
from services.interview.validation import validate_recordings
from services.ownership import owned
from utils.clock import now
from utils.ids import uid


def list_jobs(db: Session, user_id: str):
    return db.exec(
        select(Generation)
        .where(Generation.user_id == user_id)
        .order_by(col(Generation.created_at).desc())
    ).all()


def accepted_answers(db: Session, user_id: str, interview_id: str, ids: list[str]):
    answers = []
    for index, recording_id in enumerate(ids):
        item = owned(db, Recording, recording_id, user_id)
        if (
            item.interview_id != interview_id
            or item.question_index != index
            or not item.question
            or not item.transcript
        ):
            raise HTTPException(400, "인터뷰 답변 정보가 올바르지 않습니다.")
        answers.append(Answer(question=item.question, answer=item.transcript, recording_id=item.id))
    return answers


def finish_interview(db: Session, user: User, job_id: str, item: Recording, answers: list[Answer]):
    if not item.question or not item.transcript:
        raise HTTPException(400, "마지막 답변을 확인할 수 없습니다.")
    job = create_job(
        db,
        user,
        job_id,
        Generate(
            interview_id=item.interview_id,
            answers=[
                *answers,
                Answer(question=item.question, answer=item.transcript, recording_id=item.id),
            ],
        ),
    )
    db.commit()
    return job


def recorded_completion(db: Session, user_id: str, job_id: str, interview_id: str):
    job = db.get(Generation, job_id)
    if not job:
        return None
    if job.user_id != user_id or job.interview_id != interview_id:
        raise HTTPException(404, "작업을 찾을 수 없습니다.")
    final = job.answers[-1]
    return job, final.recording_id, final.answer


def create_job(db: Session, user: User, job_id: str, body: Generate):
    try:
        UUID(job_id)
    except ValueError:
        raise HTTPException(400, "올바르지 않은 작업 ID입니다.") from None
    job = db.get(Generation, job_id)
    if job:
        return owned(db, Generation, job_id, user.id)
    validate_recordings(db, user, body)
    job = Generation(
        id=job_id, user_id=user.id, interview_id=body.interview_id, summary=body.summary
    )
    job.answers = [
        GenerationAnswer(position=i, **answer.model_dump()) for i, answer in enumerate(body.answers)
    ]
    db.add(job)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        job = owned(db, Generation, job_id, user.id)
    return job


def recover_interrupted():
    # A terminated API request is retried explicitly; never silently re-run the LLM.
    with engine.begin() as connection:
        connection.execute(
            update(Generation)
            .where(col(Generation.status).in_(("pending", "running")))
            .values(
                status="failed",
                error="서버 재시작으로 중단되었습니다. 다시 시도해주세요.",
                updated_at=now(),
            )
        )


def generate_plans(payload: dict) -> DraftPlans:
    return llm_json(
        DraftPlans,
        (
            f"서로 다른 5년 계획 3개를 생성하세요. kind는 순서대로 {KINDS}입니다. "
            "첫 번째 플랜은 현재 또는 이미 생각해 둔 길, "
            "두 번째 플랜은 그 길을 선택할 수 없을 때의 삶, "
            "세 번째 플랜은 돈과 다른 사람의 시선에 얽매이지 않는 삶입니다. "
            "title은 한국어 띄어쓰기 기준 여섯 어절, questions는 서로 다른 탐색 질문 2~3개입니다. "
            "현재(0개월)와 5년 뒤(60개월에 끝나는 활동)를 포함해 일과 개인 생활의 사건을 담으세요. "
            "활동 id는 플랜 안에서 고유한 문자열, "
            "start는 0~59, duration은 1~60이며 합은 60 이하의 정수입니다. "
            "category는 work/creative/relation/rest입니다. scores는 빈 객체이고 ink는 생략하세요. "
            "사용자의 가치와 실제 제약을 반영하고 응답에 없는 사실을 확정하지 마세요."
        ),
        payload,
    )


def run_generation(job_id: str, user_id: str):
    with Session(engine, expire_on_commit=False) as db:
        job = db.exec(select(Generation).where(Generation.id == job_id).with_for_update()).first()
        if not job or job.user_id != user_id:
            raise HTTPException(404, "작업을 찾을 수 없습니다.")
        if job.status in ("running", "completed"):
            return job
        attempt = uid()
        job.status, job.attempt, job.error = "running", attempt, None
        job.updated_at = now()
        payload = job.request_payload()
        db.add(job)
        db.commit()
    try:
        result = generate_plans(payload)
        plans = result.model_dump(exclude_none=True)["plans"]
        for plan in plans:
            plan["scores"] = {}
            plan.pop("ink", None)
        with Session(engine, expire_on_commit=False) as db:
            job = db.exec(select(Generation).where(Generation.id == job_id).with_for_update()).one()
            if job.attempt != attempt or job.status != "running":
                return job
            planner = Planner(user_id=user_id, name="새 플래너", plans=plans)
            db.add(planner)
            db.flush()
            job.planner_id, job.status = planner.id, "completed"
            job.updated_at = now()
            db.add(job)
            db.commit()
            return job
    except Exception:
        with Session(engine, expire_on_commit=False) as db:
            job = db.exec(select(Generation).where(Generation.id == job_id).with_for_update()).one()
            if job.attempt == attempt and job.status == "running":
                job.status = "failed"
                job.error = "플랜 생성에 실패했습니다. 다시 시도해주세요."
                job.updated_at = now()
                db.add(job)
                db.commit()
            return job
