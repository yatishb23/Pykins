"""Job API request/response schemas."""

from datetime import datetime

from pydantic import BaseModel, Field


class JobCreate(BaseModel):
    """Schema for creating a new job."""
    name: str = Field(..., min_length=1, max_length=255, pattern=r"^[a-zA-Z0-9_\-. ]+$")
    description: str | None = None
    pipeline_yaml: str = Field(..., min_length=1)
    scm_url: str | None = None
    scm_branch: str = "main"
    webhook_secret: str | None = None


class JobUpdate(BaseModel):
    """Schema for updating a job."""
    name: str | None = Field(None, min_length=1, max_length=255, pattern=r"^[a-zA-Z0-9_\-. ]+$")
    description: str | None = None
    pipeline_yaml: str | None = None
    scm_url: str | None = None
    scm_branch: str | None = None
    webhook_secret: str | None = None
    enabled: bool | None = None


class JobResponse(BaseModel):
    """Schema for job API responses."""
    id: int
    name: str
    description: str | None
    pipeline_yaml: str
    scm_url: str | None
    scm_branch: str
    webhook_secret: str | None
    enabled: bool
    last_build_number: int
    created_at: datetime
    updated_at: datetime
    last_build_status: str | None = None

    model_config = {"from_attributes": True}


class JobListResponse(BaseModel):
    """Paginated list of jobs."""
    jobs: list[JobResponse]
    total: int
    page: int
    per_page: int
