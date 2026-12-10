import pytest

from main import app
from models.generations import Generation
from services.planner import generations


@pytest.mark.anyio
async def test_startup_marks_interrupted_jobs_as_failed(database, db, client, monkeypatch):
    monkeypatch.setattr(generations, "engine", database)
    jobs = [
        Generation(user_id="user", status=status, payload={})
        for status in ("pending", "running", "completed", "failed")
    ]
    db.add_all(jobs)
    await db.commit()
    before = {job.id: job.updated_at for job in jobs}
    async with app.router.lifespan_context(app):
        assert (await client.get("/api/health")).json() == {"status": "ok"}
    for job in jobs:
        previous_status = job.status
        await db.refresh(job)
        if previous_status in ("pending", "running"):
            assert job.status == "failed"
            assert job.error == "서버 재시작으로 중단되었습니다. 다시 시도해주세요."
            assert job.updated_at > before[job.id]
        else:
            assert job.status == previous_status
            assert job.error is None
            assert job.updated_at == before[job.id]
