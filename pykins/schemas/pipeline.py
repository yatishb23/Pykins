"""Pipeline YAML definition schemas."""

from pydantic import BaseModel, Field


class StepDefinition(BaseModel):
    """A single build step within a stage."""
    run: str | None = None
    uses: str | None = None
    with_args: dict[str, str] | None = Field(None, alias="with")
    name: str | None = None
    working_dir: str | None = None
    env: dict[str, str] | None = None
    timeout: int = Field(default=3600, ge=10, le=86400, description="Step timeout in seconds")


class StageDefinition(BaseModel):
    """A pipeline stage containing one or more steps."""
    name: str
    steps: list[StepDefinition]
    when: str | None = None
    allow_failure: bool = False


class PostActions(BaseModel):
    """Post-build actions triggered based on build outcome."""
    always: list[StepDefinition] | None = None
    success: list[StepDefinition] | None = None
    failure: list[StepDefinition] | None = None


class PipelineDefinition(BaseModel):
    """The root pipeline definition, parsed from YAML."""
    agent: str = "any"
    environment: dict[str, str] | None = None
    stages: list[StageDefinition]
    post: PostActions | None = None
    timeout: int = Field(default=7200, ge=60, le=86400, description="Pipeline timeout in seconds")
