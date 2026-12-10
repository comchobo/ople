from fastapi import APIRouter, BackgroundTasks

from models.generations import Generation
from routers.dependencies import DB, CurrentUser
from schemas.generations import Generate
from services.planner import generations

router = APIRouter(prefix="/generations")


def job_info(job: Generation):
    return {
        "id": job.id,
        "status": job.status,
        "planner_id": job.planner_id,
        "error": job.error,
        "created_at": job.created_at,
    }


@router.get("")
async def list_generations(user: CurrentUser, db: DB):
    return [job_info(job) for job in await generations.list_jobs(db, user.id)]


@router.post("/{job_id}")
async def create_generation(
    job_id: str, body: Generate, user: CurrentUser, db: DB, tasks: BackgroundTasks
):
    job = await generations.create_job(db, user, job_id, body)
    if body.summary is None and job.status == "pending":
        tasks.add_task(generations.run_generation, job.id, job.user_id)
    return job_info(job)


@router.post("/{job_id}/run")
async def generate(job_id: str, user: CurrentUser, db: DB):
    await db.commit()  # Release the auth query's connection before generation.
    return job_info(await generations.run_generation(job_id, user.id))
