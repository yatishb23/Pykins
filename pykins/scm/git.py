"""Git integration — clone, checkout, and fetch operations."""

import os
from pathlib import Path

import git


async def clone_repo(
    url: str,
    branch: str,
    workspace: Path,
    depth: int = 1,
) -> str:
    """
    Clone a git repository into the workspace.

    Args:
        url: Git repository URL.
        branch: Branch to clone.
        workspace: Target directory.
        depth: Clone depth (1 for shallow clone).

    Returns:
        HEAD commit SHA.
    """
    import asyncio
    def _clone():
        repo = git.Repo.clone_from(
            url,
            str(workspace),
            branch=branch,
            depth=depth,
        )
        return repo.head.commit.hexsha
        
    return await asyncio.to_thread(_clone)


async def get_latest_sha(url: str, branch: str = "main") -> str | None:
    """
    Get the latest commit SHA from a remote repository without cloning.

    Returns:
        SHA string or None if unable to fetch.
    """
    try:
        g = git.cmd.Git()
        refs = g.ls_remote(url, branch)
        if refs:
            return refs.split("\t")[0]
    except Exception:
        pass
    return None


async def checkout(workspace: Path, ref: str) -> None:
    """Checkout a specific commit or branch in an existing repo."""
    repo = git.Repo(str(workspace))
    repo.git.checkout(ref)
