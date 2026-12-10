from fastapi import HTTPException
from sqlmodel.ext.asyncio.session import AsyncSession

from models.recordings import Recording
from models.users import User
from schemas.interviews import Interview
from services.ownership import owned


async def validate_recordings(db: AsyncSession, user: User, interview: Interview):
    for index, answer in enumerate(interview.answers):
        recording = await owned(db, Recording, answer.recording_id, user.id)
        if recording.interview_id != interview.interview_id or recording.question_index != index:
            raise HTTPException(400, "인터뷰 녹음 정보가 올바르지 않습니다.")
        if recording.question is not None and (recording.question, recording.transcript) != (
            answer.question,
            answer.answer,
        ):
            raise HTTPException(400, "인식된 인터뷰 답변과 일치하지 않습니다.")
