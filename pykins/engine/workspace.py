"""Workspace management — creates and cleans up isolated build workspaces."""

import shutil
from pathlib import Path

from pykins.config import settings


def get_workspace_path(job_name: str, build_number: int) -> Path:
    """Get the workspace directory path for a specific build."""
    safe_name = job_name.replace(" ", "_").replace("/", "_")
    return settings.WORKSPACE_DIR / safe_name / str(build_number)


def create_workspace(job_name: str, build_number: int) -> Path:
    """
    Create an isolated workspace directory for a build, ensuring it is completely empty.

    Returns:
        Path to the created workspace directory.
    """
    workspace = get_workspace_path(job_name, build_number)
    if workspace.exists():
        shutil.rmtree(workspace, ignore_errors=True)
    workspace.mkdir(parents=True, exist_ok=True)
    return workspace


def cleanup_workspace(workspace: Path) -> None:
    """Remove a workspace directory and all its contents."""
    if workspace.exists():
        shutil.rmtree(workspace, ignore_errors=True)


def get_log_path(job_name: str, build_number: int) -> Path:
    """Get the log file path for a specific build."""
    safe_name = job_name.replace(" ", "_").replace("/", "_")
    log_dir = settings.LOG_DIR / safe_name
    log_dir.mkdir(parents=True, exist_ok=True)
    return log_dir / f"build_{build_number}.log"


def get_artifact_dir(job_name: str, build_number: int) -> Path:
    """Get the artifact directory for a specific build."""
    safe_name = job_name.replace(" ", "_").replace("/", "_")
    artifact_dir = settings.ARTIFACT_DIR / safe_name / str(build_number)
    artifact_dir.mkdir(parents=True, exist_ok=True)
    return artifact_dir
