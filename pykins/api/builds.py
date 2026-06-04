"""Builds API router — build details, logs, stages, and abort."""

from fastapi import APIRouter, Depends, HTTPException, Query
from fastapi.responses import PlainTextResponse
from sqlalchemy.ext.asyncio import AsyncSession

from pykins.database import get_db
from pykins.schemas.build import BuildResponse, BuildListResponse, StageResponse
from pykins.services import build_service

router = APIRouter(prefix="/api/builds", tags=["builds"])


@router.get("", response_model=BuildListResponse)
async def list_all_builds(
    page: int = Query(1, ge=1),
    per_page: int = Query(20, ge=1, le=100),
    db: AsyncSession = Depends(get_db),
):
    """List all builds across all jobs."""
    builds, total = await build_service.list_builds(db, page=page, per_page=per_page)

    build_responses = []
    for b in builds:
        job_name = b.job.name if b.job else None
        build_responses.append(
            BuildResponse(
                id=b.id,
                job_id=b.job_id,
                job_name=job_name,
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
                stages=[StageResponse.model_validate(s) for s in (b.stages or [])],
            )
        )

    return BuildListResponse(builds=build_responses, total=total, page=page, per_page=per_page)


@router.get("/recent")
async def recent_builds(
    limit: int = Query(10, ge=1, le=50),
    db: AsyncSession = Depends(get_db),
):
    """Get the most recent builds across all jobs."""
    builds = await build_service.list_recent_builds(db, limit=limit)
    return [
        BuildResponse(
            id=b.id,
            job_id=b.job_id,
            job_name=b.job.name if b.job else None,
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
            stages=[StageResponse.model_validate(s) for s in (b.stages or [])],
        )
        for b in builds
    ]


@router.get("/{build_id}", response_model=BuildResponse)
async def get_build(build_id: int, db: AsyncSession = Depends(get_db)):
    """Get build details with stages."""
    result = await build_service.get_build_with_job(db, build_id)
    if not result:
        raise HTTPException(status_code=404, detail="Build not found")

    build, job = result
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
        stages=[StageResponse.model_validate(s) for s in (build.stages or [])],
    )


@router.get("/{build_id}/log")
async def get_build_log(
    build_id: int,
    offset: int = Query(0, ge=0),
    db: AsyncSession = Depends(get_db),
):
    """Get build log content with offset support for streaming."""
    log_text, total_lines = await build_service.get_build_log(db, build_id, offset=offset)
    return {
        "log": log_text,
        "total_lines": total_lines,
        "offset": offset,
    }


@router.get("/{build_id}/stages", response_model=list[StageResponse])
async def get_build_stages(build_id: int, db: AsyncSession = Depends(get_db)):
    """Get stage execution details for a build."""
    stages = await build_service.get_build_stages(db, build_id)
    return [StageResponse.model_validate(s) for s in stages]


@router.post("/{build_id}/abort")
async def abort_build(build_id: int, db: AsyncSession = Depends(get_db)):
    """Abort a running or queued build."""
    aborted = await build_service.abort_build_by_id(db, build_id)
    if not aborted:
        raise HTTPException(
            status_code=400,
            detail="Build cannot be aborted (not running or queued)",
        )
    return {"message": "Build abort signal sent", "build_id": build_id}
