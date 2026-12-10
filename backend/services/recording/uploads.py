from anyio import CapacityLimiter
from fastapi import HTTPException, UploadFile
from sqlmodel.ext.asyncio.session import AsyncSession

from models.recordings import InterviewQuestion, Recording
from services.external.transcription import transcribe
from services.recording.storage import save_audio

_recording_slots = CapacityLimiter(4)


async def record(
    db: AsyncSession,
    user_id: str,
    audio: UploadFile,
    content_type: str | None,
    interview_id: str,
    question_index: int,
    question: str,
):
    content_type = (content_type or "").split(";")[0]
    extensions = {"audio/webm": "webm", "audio/mp4": "mp4", "audio/ogg": "ogg", "audio/wav": "wav"}
    if content_type not in extensions:
        raise HTTPException(415, "지원하지 않는 녹음 형식입니다.")
    # Release the authentication/answer reads before queueing large payloads.
    await db.commit()
    async with _recording_slots:
        return await _record(
            db,
            user_id,
            audio,
            content_type,
            extensions[content_type],
            interview_id,
            question_index,
            question,
        )


async def _record(
    db: AsyncSession,
    user_id: str,
    audio: UploadFile,
    content_type: str,
    extension: str,
    interview_id: str,
    question_index: int,
    question: str,
):
    data = await audio.read(20 * 1024 * 1024 + 1)
    if not data or len(data) > 20 * 1024 * 1024:
        raise HTTPException(413, "녹음 파일은 20MB 이하여야 합니다.")
    stored = await db.get(InterviewQuestion, (user_id, interview_id, question_index))
    if stored and stored.text != question:
        raise HTTPException(400, "현재 인터뷰 질문과 일치하지 않습니다.")
    filename = await save_audio(data, extension)
    item = Recording(
        user_id=user_id,
        interview_id=interview_id,
        question_index=question_index,
        filename=filename,
        content_type=content_type,
        question=question,
    )
    db.add(item)
    await db.commit()
    text = await transcribe(data, content_type)
    item.transcript = text
    db.add(item)
    await db.flush()
    return item
