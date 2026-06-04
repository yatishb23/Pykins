"""Jobs API router — CRUD operations and build triggering for CI/CD jobs."""

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.ext.asyncio import AsyncSession

from pykins.database import get_db
from pykins.schemas.job import JobCreate, JobUpdate, JobResponse, JobListResponse
from pykins.schemas.build import BuildResponse, BuildListResponse, BuildTriggerRequest
from pykins.api.auth import get_optional_user
from pykins.services import job_service, build_service
from pykins.services.queue_service import build_queue

router = APIRouter(prefix="/api/jobs", tags=["jobs"])


@router.get("", response_model=JobListResponse)
async def list_jobs(
    page: int = Query(1, ge=1),
    per_page: int = Query(20, ge=1, le=100),
    search: str | None = Query(None),
    db: AsyncSession = Depends(get_db),
):
    """List all jobs with pagination and optional search."""
    jobs, total = await job_service.list_jobs(db, page=page, per_page=per_page, search=search)

    job_responses = []
    for job in jobs:
        last_status = await job_service.get_job_with_last_build_status(db, job)
        resp = JobResponse.model_validate(job)
        resp.last_build_status = last_status
        job_responses.append(resp)

    return JobListResponse(jobs=job_responses, total=total, page=page, per_page=per_page)


@router.post("", response_model=JobResponse, status_code=201)
async def create_job(data: JobCreate, db: AsyncSession = Depends(get_db)):
    """Create a new CI/CD job."""
    try:
        job = await job_service.create_job(db, data)
        return JobResponse.model_validate(job)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


@router.get("/{job_id}", response_model=JobResponse)
async def get_job(job_id: int, db: AsyncSession = Depends(get_db)):
    """Get job details by ID."""
    job = await job_service.get_job(db, job_id)
    if not job:
        raise HTTPException(status_code=404, detail="Job not found")
    last_status = await job_service.get_job_with_last_build_status(db, job)
    resp = JobResponse.model_validate(job)
    resp.last_build_status = last_status
    return resp


@router.put("/{job_id}", response_model=JobResponse)
async def update_job(job_id: int, data: JobUpdate, db: AsyncSession = Depends(get_db)):
    """Update an existing job."""
    try:
        job = await job_service.update_job(db, job_id, data)
        if not job:
            raise HTTPException(status_code=404, detail="Job not found")
        return JobResponse.model_validate(job)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


@router.delete("/{job_id}", status_code=204)
async def delete_job(job_id: int, db: AsyncSession = Depends(get_db)):
    """Delete a job and all its builds."""
    deleted = await job_service.delete_job(db, job_id)
    if not deleted:
        raise HTTPException(status_code=404, detail="Job not found")


@router.post("/{job_id}/build", response_model=BuildResponse, status_code=201)
async def trigger_build(
    job_id: int,
    data: BuildTriggerRequest = BuildTriggerRequest(),
    db: AsyncSession = Depends(get_db),
    current_user=Depends(get_optional_user),
):
    """Trigger a new build for a job."""
    try:
        job = await job_service.get_job(db, job_id)
        if not job:
            raise HTTPException(status_code=404, detail="Job not found")

        build = await build_service.trigger_build(
            db, 
            job_id, 
            trigger=data.trigger, 
            parameters=data.parameters,
            user_id=current_user.id if current_user else None
        )

        # Enqueue the build
        await build_queue.enqueue(
            build_id=build.id,
            job_id=job.id,
            job_name=job.name,
            build_number=build.build_number,
        )

        return BuildResponse(
            id=build.id,
            job_id=build.job_id,
            job_name=job.name,
            build_number=build.build_number,
            status=build.status,
            trigger=build.trigger,
            started_at=build.started_at,
            finished_at=build.finished_at,
            duration_ms=build.duration_ms,
            parameters=build.parameters,
            commit_sha=build.commit_sha,
            error_message=build.error_message,
            created_at=build.created_at,
        )
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


@router.get("/{job_id}/builds", response_model=BuildListResponse)
async def list_builds_for_job(
    job_id: int,
    page: int = Query(1, ge=1),
    per_page: int = Query(20, ge=1, le=100),
    db: AsyncSession = Depends(get_db),
):
    """List all builds for a specific job."""
    job = await job_service.get_job(db, job_id)
    if not job:
        raise HTTPException(status_code=404, detail="Job not found")

    builds, total = await build_service.list_builds(db, job_id=job_id, page=page, per_page=per_page)

    build_responses = [
        BuildResponse(
            id=b.id,
            job_id=b.job_id,
            job_name=job.name,
            build_number=b.build_number,
            status=b.status,
            trigger=b.trigger,
            started_at=b.started_at,
            finished_at=b.finished_at,
            duration_ms=b.duration_ms,
            parameters=b.parameters,
            commit_sha=b.commit_sha,
            error_message=b.error_message,
            created_at=b.created_at,
            stages=[],
        )
        for b in builds
    ]

    return BuildListResponse(builds=build_responses, total=total, page=page, per_page=per_page)
