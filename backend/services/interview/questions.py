from fastapi import HTTPException
from sqlalchemy.exc import IntegrityError
from sqlmodel.ext.asyncio.session import AsyncSession

from models.recordings import InterviewQuestion
from models.users import User
from schemas.interviews import Interview, Question
from services.external.llm import llm_json
from services.interview.validation import validate_recordings


async def next_question(db: AsyncSession, user: User, interview: Interview) -> Question:
    index = len(interview.answers)
    if index >= 10:
        raise HTTPException(400, "인터뷰가 완료되었습니다.")
    await validate_recordings(db, user, interview)
    key = (user.id, interview.interview_id, index)
    stored = await db.get(InterviewQuestion, key)
    if stored:
        return Question(question=stored.text)
    await db.commit()  # Don't hold a connection during generation.
    result = await llm_json(
        Question,
        (
            f"총 10문항 중 {index + 1}번째 질문 하나를 생성하세요. "
            "이전 질문과 모든 응답을 참고해 반복하지 말고 자연스럽게 심화하세요. "
            "10문항 전체에서 현재 유지/변화, 일·창작·관계·휴식, 현재 방향의 발전·대안·"
            "자유롭게 원하는 삶, 시간·비용·책임·제약을 탐색하세요. "
            "질문 문구는 한국어로 2~4문장으로만 작성하세요. "
            "앞 문장에서는 짧게 맥락을 제시하세요. "
            "마지막 문장에서 한 번에 답할 수 있는 질문 하나만 하세요."
        ),
        interview.model_dump(),
    )
    db.add(
        InterviewQuestion(
            user_id=key[0], interview_id=key[1], question_index=index, text=result.question
        )
    )
    try:
        await db.commit()
    except IntegrityError:
        await db.rollback()
        stored = await db.get(InterviewQuestion, key)
        if stored:
            return Question(question=stored.text)
        raise
    return result
