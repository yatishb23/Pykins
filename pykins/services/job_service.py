"""Job service — business logic for CI/CD job management."""

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from pykins.engine.parser import validate_pipeline_yaml
from pykins.models.build import Build, BuildStatus
from pykins.models.job import Job
from pykins.schemas.job import JobCreate, JobUpdate, JobResponse


async def create_job(session: AsyncSession, data: JobCreate) -> Job:
    """Create a new CI/CD job after validating its pipeline YAML."""
    # Validate pipeline YAML
    is_valid, error = validate_pipeline_yaml(data.pipeline_yaml)
    if not is_valid:
        raise ValueError(f"Invalid pipeline YAML: {error}")

    # Check for duplicate name
    existing = await session.execute(select(Job).where(Job.name == data.name))
    if existing.scalar_one_or_none():
        raise ValueError(f"Job with name '{data.name}' already exists")

    job = Job(
        name=data.name,
        description=data.description,
        pipeline_yaml=data.pipeline_yaml,
        scm_url=data.scm_url,
        scm_branch=data.scm_branch,
        webhook_secret=data.webhook_secret,
    )
    session.add(job)
    await session.flush()
    await session.refresh(job)
    return job

async def get_jobs_by_scm(session: AsyncSession, scm_url: str, branch: str) -> list[Job]:
    """Find all enabled jobs matching a specific repository and branch."""
    # Note: in real-world you'd want robust URL matching (ignoring .git, ssh vs https).
    # Here we do a simple exact/ilike match for demonstration.
    result = await session.execute(
        select(Job)
        .where(Job.enabled == True)
        .where(Job.scm_url.ilike(f"%{scm_url}%"))
        .where(Job.scm_branch == branch)
    )
    return list(result.scalars().all())


async def get_job(session: AsyncSession, job_id: int) -> Job | None:
    """Get a job by ID."""
    return await session.get(Job, job_id)


async def get_job_by_name(session: AsyncSession, name: str) -> Job | None:
    """Get a job by name."""
    result = await session.execute(select(Job).where(Job.name == name))
    return result.scalar_one_or_none()


async def list_jobs(
    session: AsyncSession,
    page: int = 1,
    per_page: int = 20,
    search: str | None = None,
) -> tuple[list[Job], int]:
    """List jobs with pagination and optional search."""
    query = select(Job)

    if search:
        query = query.where(Job.name.ilike(f"%{search}%"))

    # Get total count
    count_query = select(func.count()).select_from(query.subquery())
    total = (await session.execute(count_query)).scalar() or 0

    # Get paginated results
    query = query.order_by(Job.updated_at.desc())
    query = query.offset((page - 1) * per_page).limit(per_page)
    result = await session.execute(query)
    jobs = list(result.scalars().all())

    return jobs, total


async def update_job(session: AsyncSession, job_id: int, data: JobUpdate) -> Job | None:
    """Update an existing job."""
    job = await session.get(Job, job_id)
    if not job:
        return None

    update_data = data.model_dump(exclude_unset=True)

    # Validate pipeline YAML if it's being updated
    if "pipeline_yaml" in update_data:
        is_valid, error = validate_pipeline_yaml(update_data["pipeline_yaml"])
        if not is_valid:
            raise ValueError(f"Invalid pipeline YAML: {error}")

    # Check name uniqueness if being updated
    if "name" in update_data and update_data["name"] != job.name:
        existing = await session.execute(
            select(Job).where(Job.name == update_data["name"])
        )
        if existing.scalar_one_or_none():
            raise ValueError(f"Job with name '{update_data['name']}' already exists")

    for key, value in update_data.items():
        setattr(job, key, value)

    await session.flush()
    await session.refresh(job)
    return job


async def delete_job(session: AsyncSession, job_id: int) -> bool:
    """Delete a job and all its builds."""
    job = await session.get(Job, job_id)
    if not job:
        return False
    await session.delete(job)
    return True


async def get_job_with_last_build_status(session: AsyncSession, job: Job) -> str | None:
    """Get the status of the last build for a job."""
    result = await session.execute(
        select(Build.status)
        .where(Build.job_id == job.id)
        .order_by(Build.build_number.desc())
        .limit(1)
    )
    status = result.scalar_one_or_none()
    return status.value if status else None
