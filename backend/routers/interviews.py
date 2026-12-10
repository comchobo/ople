from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, BackgroundTasks, File, Form, HTTPException, Response, UploadFile

from models.recordings import InterviewQuestion
from routers.dependencies import DB, CurrentUser
from routers.generations import job_info
from schemas.interviews import Interview
from services.external.speech import speak_question
from services.interview import questions, summaries
from services.planner import generations
from services.recording import uploads

router = APIRouter(prefix="/interview")


@router.post("/question")
async def question(body: Interview, user: CurrentUser, db: DB):
    return await questions.next_question(db, user, body)


@router.post("/summary")
async def summary(body: Interview, user: CurrentUser, db: DB):
    return await summaries.summarize(db, user, body)


@router.get("/{interview_id}/questions/{index}/audio")
async def question_audio(interview_id: str, index: int, user: CurrentUser, db: DB):
    stored = await db.get(InterviewQuestion, (user.id, interview_id, index))
    if not stored:
        raise HTTPException(404, "질문을 찾을 수 없습니다.")
    await db.commit()  # Release the read transaction before waiting on Polly.
    return Response(
        await speak_question(stored.text),
        media_type="audio/mpeg",
        headers={"Cache-Control": "private, no-store"},
    )


@router.post("/recording")
async def recording(
    user: CurrentUser,
    db: DB,
    tasks: BackgroundTasks,
    audio: Annotated[UploadFile, File()],
    interview_id: Annotated[str, Form(min_length=1, max_length=100)],
    question_index: Annotated[int, Form(ge=0, le=9)],
    duration: Annotated[float, Form(gt=0, le=180)],
    question: Annotated[str, Form(min_length=1, max_length=1000)],
    job_id: Annotated[UUID | None, Form()] = None,
    previous_recording_ids: Annotated[list[str] | None, Form(max_length=9)] = None,
):
    answers = None
    if job_id is not None:
        if question_index != 9 or not previous_recording_ids or len(previous_recording_ids) != 9:
            raise HTTPException(400, "아홉 개의 이전 답변이 필요합니다.")
        existing = await generations.recorded_completion(db, user.id, str(job_id), interview_id)
        if existing:
            job, recording_id, transcript = existing
            await db.commit()
            if job.status == "pending":
                tasks.add_task(generations.run_generation, job.id, user.id)
            return {"recording_id": recording_id, "text": transcript, "job": job_info(job)}
        answers = await generations.accepted_answers(
            db, user.id, interview_id, previous_recording_ids
        )
    item = await uploads.record(
        db, user.id, audio, audio.content_type, interview_id, question_index, question
    )
    result = {"recording_id": item.id, "text": item.transcript}
    if answers is not None and job_id is not None:
        job = await generations.finish_interview(db, user, str(job_id), item, answers)
        if job.payload.get("interview_id") != interview_id:
            raise HTTPException(404, "작업을 찾을 수 없습니다.")
        if job.status == "pending":
            tasks.add_task(generations.run_generation, job.id, job.user_id)
        final = job.payload["answers"][-1]
        return {
            "recording_id": final["recording_id"],
            "text": final["answer"],
            "job": job_info(job),
        }
    else:
        await db.commit()
    return result
