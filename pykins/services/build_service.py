"""Build service — business logic for build management and triggering."""

from datetime import datetime, timezone

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from pykins.engine.executor import abort_build as engine_abort_build
from pykins.engine.log_streamer import log_hub
from pykins.engine.workspace import get_log_path
from pykins.models.build import Build, BuildStatus
from pykins.models.job import Job
from pykins.models.stage import StageExecution


async def trigger_build(
    session: AsyncSession,
    job_id: int,
    trigger: str = "manual",
    parameters: dict | None = None,
    user_id: int | None = None,
) -> Build:
    """
    Create a new build for a job and enqueue it for execution.

    Args:
        session: Database session.
        job_id: The job to build.
        trigger: What triggered the build (manual, webhook, cron).
        parameters: Optional build parameters.
        user_id: The user who triggered the build (optional).

    Returns:
        The created Build object.
    """
    job = await session.get(Job, job_id)
    if not job:
        raise ValueError(f"Job {job_id} not found")
    if not job.enabled:
        raise ValueError(f"Job '{job.name}' is disabled")

    # Increment build number
    job.last_build_number += 1
    build_number = job.last_build_number

    build = Build(
        job_id=job_id,
        build_number=build_number,
        status=BuildStatus.QUEUED,
        trigger=trigger,
        parameters=parameters,
        triggered_by_user_id=user_id,
    )
    session.add(build)
    await session.flush()
    await session.refresh(build)
    return build


async def get_build(session: AsyncSession, build_id: int) -> Build | None:
    """Get a build by ID with its stages."""
    result = await session.execute(
        select(Build)
        .options(selectinload(Build.stages))
        .where(Build.id == build_id)
    )
    return result.scalar_one_or_none()


async def get_build_with_job(session: AsyncSession, build_id: int) -> tuple[Build, Job] | None:
    """Get a build and its parent job."""
    result = await session.execute(
        select(Build)
        .options(selectinload(Build.stages), selectinload(Build.job))
        .where(Build.id == build_id)
    )
    build = result.scalar_one_or_none()
    if build:
        return build, build.job
    return None


async def list_builds(
    session: AsyncSession,
    job_id: int | None = None,
    page: int = 1,
    per_page: int = 20,
    status: BuildStatus | None = None,
) -> tuple[list[Build], int]:
    """List builds with pagination and optional filters."""
    query = select(Build).options(selectinload(Build.stages))

    if job_id is not None:
        query = query.where(Build.job_id == job_id)
    if status:
        query = query.where(Build.status == status)

    # Get total count
    count_query = select(func.count()).select_from(query.subquery())
    total = (await session.execute(count_query)).scalar() or 0

    # Get paginated results
    query = query.order_by(Build.created_at.desc())
    query = query.offset((page - 1) * per_page).limit(per_page)
    result = await session.execute(query)
    builds = list(result.scalars().all())

    return builds, total


async def list_recent_builds(
    session: AsyncSession,
    limit: int = 10,
) -> list[Build]:
    """Get the most recent builds across all jobs."""
    result = await session.execute(
        select(Build)
        .options(selectinload(Build.stages), selectinload(Build.job))
        .order_by(Build.created_at.desc())
        .limit(limit)
    )
    return list(result.scalars().all())


async def abort_build_by_id(session: AsyncSession, build_id: int) -> bool:
    """Abort a running build."""
    build = await session.get(Build, build_id)
    if not build:
        return False

    if build.status == BuildStatus.QUEUED:
        build.status = BuildStatus.ABORTED
        build.finished_at = datetime.now(timezone.utc)
        await session.flush()
        return True

    if build.status == BuildStatus.RUNNING:
        return await engine_abort_build(build_id)

    return False


async def get_build_log(session: AsyncSession, build_id: int, offset: int = 0) -> tuple[str, int]:
    """
    Get build log content.

    Args:
        session: Database session.
        build_id: Build to get logs for.
        offset: Line offset to start from.

    Returns:
        Tuple of (log_text, total_lines).
    """
    # Check if build is actively streaming
    streamer = log_hub.get_streamer(build_id)
    if streamer:
        lines = streamer.get_lines(offset)
        return "\n".join(lines), streamer.line_count

    # Otherwise read from file
    build = await session.get(Build, build_id)
    if not build or not build.log_path:
        return "", 0

    try:
        from pathlib import Path
        log_path = Path(build.log_path)
        if log_path.exists():
            with open(log_path, "r", encoding="utf-8") as f:
                all_lines = f.readlines()
                lines = all_lines[offset:]
                return "".join(lines), len(all_lines)
    except Exception:
        pass

    return "", 0


async def get_build_stages(session: AsyncSession, build_id: int) -> list[StageExecution]:
    """Get all stage executions for a build."""
    result = await session.execute(
        select(StageExecution)
        .where(StageExecution.build_id == build_id)
        .order_by(StageExecution.order)
    )
    return list(result.scalars().all())


async def get_dashboard_stats(session: AsyncSession) -> dict:
    """Get aggregated statistics for the dashboard."""
    total_jobs = (await session.execute(select(func.count(Job.id)))).scalar() or 0

    total_builds = (await session.execute(select(func.count(Build.id)))).scalar() or 0

    running_builds = (
        await session.execute(
            select(func.count(Build.id)).where(Build.status == BuildStatus.RUNNING)
        )
    ).scalar() or 0

    queued_builds = (
        await session.execute(
            select(func.count(Build.id)).where(Build.status == BuildStatus.QUEUED)
        )
    ).scalar() or 0

    successful_builds = (
        await session.execute(
            select(func.count(Build.id)).where(Build.status == BuildStatus.SUCCESS)
        )
    ).scalar() or 0

    failed_builds = (
        await session.execute(
            select(func.count(Build.id)).where(Build.status == BuildStatus.FAILURE)
        )
    ).scalar() or 0

    success_rate = (
        round(successful_builds / total_builds * 100, 1) if total_builds > 0 else 0
    )

    return {
        "total_jobs": total_jobs,
        "total_builds": total_builds,
        "running_builds": running_builds,
        "queued_builds": queued_builds,
        "successful_builds": successful_builds,
        "failed_builds": failed_builds,
        "success_rate": success_rate,
    }
