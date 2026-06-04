"""Build API request/response schemas."""

from datetime import datetime

from pydantic import BaseModel

from pykins.models.build import BuildStatus
from pykins.models.stage import StageStatus


class BuildTriggerRequest(BaseModel):
    """Schema for triggering a new build."""
    trigger: str = "manual"
    parameters: dict | None = None


class StageResponse(BaseModel):
    """Schema for stage execution in API responses."""
    id: int
    name: str
    status: StageStatus
    started_at: datetime | None
    finished_at: datetime | None
    duration_ms: int | None
    order: int

    model_config = {"from_attributes": True}


class BuildResponse(BaseModel):
    """Schema for build API responses."""
    id: int
    job_id: int
    job_name: str | None = None
    build_number: int
    status: BuildStatus
    trigger: str
    started_at: datetime | None
    finished_at: datetime | None
    duration_ms: int | None
    parameters: dict | None
    commit_sha: str | None
    error_message: str | None
    created_at: datetime
    stages: list[StageResponse] = []

    model_config = {"from_attributes": True}


class BuildListResponse(BaseModel):
    """Paginated list of builds."""
    builds: list[BuildResponse]
    total: int
    page: int
    per_page: int
