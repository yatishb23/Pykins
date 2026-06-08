"""Webhooks API router — receive SCM push events and trigger builds."""

import hmac
import hashlib
from fastapi import APIRouter, Depends, Header, HTTPException, Request, BackgroundTasks
from sqlalchemy.ext.asyncio import AsyncSession

from pykins.database import get_db
from pykins.services import job_service, build_service

router = APIRouter(prefix="/api/webhooks", tags=["webhooks"])

def verify_github_signature(payload: bytes, signature: str, secret: str) -> bool:
    """Verify GitHub webhook HMAC signature."""
    mac = hmac.new(secret.encode(), msg=payload, digestmod=hashlib.sha256)
    expected_signature = f"sha256={mac.hexdigest()}"
    return hmac.compare_digest(expected_signature, signature)

@router.post("/github")
async def github_webhook(
    request: Request,
    background_tasks: BackgroundTasks,
    x_github_event: str = Header(None),
    x_hub_signature_256: str = Header(None),
    db: AsyncSession = Depends(get_db)
):
    """Handle incoming GitHub webhooks."""
    if x_github_event != "push":
        # We only care about push events right now
        return {"status": "ignored", "reason": f"Event {x_github_event} not supported"}

    payload = await request.body()
    data = await request.json()

    # Extract repository URL and branch
    repo_url = data.get("repository", {}).get("clone_url")
    ref = data.get("ref", "")
    if not repo_url or not ref.startswith("refs/heads/"):
        raise HTTPException(status_code=400, detail="Invalid payload: missing repo_url or ref")

    branch = ref.replace("refs/heads/", "")
    commit_sha = data.get("after")

    # Find jobs matching this repository and branch
    jobs = await job_service.get_jobs_by_scm(db, repo_url, branch)
    if not jobs:
        return {"status": "ignored", "reason": "No matching jobs found"}

    triggered_jobs = []
    
    # Process each matched job, verifying its signature if it has one configured
    for job in jobs:
        if job.webhook_secret:
            if not x_hub_signature_256:
                continue # Skip if job requires signature but none provided
            if not verify_github_signature(payload, x_hub_signature_256, job.webhook_secret):
                continue # Skip if signature doesn't match
                
        # Trigger build
        try:
            build = await build_service.trigger_build(
                session=db,
                job_id=job.id,
                trigger=f"GitHub Webhook ({commit_sha[:7]}...)" if commit_sha else "GitHub Webhook",
                parameters={"commit_sha": commit_sha} if commit_sha else None
            )
            triggered_jobs.append({"job_id": job.id, "build_id": build.id})
        except Exception as e:
            # Just log and continue if one job fails to trigger
            print(f"Failed to trigger job {job.id}: {e}")

    return {"status": "success", "triggered": triggered_jobs}


@router.post("/gitlab")
async def gitlab_webhook(
    request: Request,
    background_tasks: BackgroundTasks,
    x_gitlab_event: str = Header(None),
    x_gitlab_token: str = Header(None),
    db: AsyncSession = Depends(get_db)
):
    """Handle incoming GitLab webhooks."""
    if x_gitlab_event != "Push Hook":
        return {"status": "ignored", "reason": f"Event {x_gitlab_event} not supported"}

    data = await request.json()
    repo_url = data.get("project", {}).get("git_http_url")
    ref = data.get("ref", "")
    
    if not repo_url or not ref.startswith("refs/heads/"):
        raise HTTPException(status_code=400, detail="Invalid payload: missing repo_url or ref")

    branch = ref.replace("refs/heads/", "")
    commit_sha = data.get("after")

    jobs = await job_service.get_jobs_by_scm(db, repo_url, branch)
    if not jobs:
        return {"status": "ignored", "reason": "No matching jobs found"}

    triggered_jobs = []
    
    for job in jobs:
        if job.webhook_secret:
            if not x_gitlab_token or not hmac.compare_digest(job.webhook_secret, x_gitlab_token):
                continue
                
        # Trigger build
        try:
            build = await build_service.trigger_build(
                session=db,
                job_id=job.id,
                trigger=f"GitLab Webhook ({commit_sha[:7]}...)" if commit_sha else "GitLab Webhook",
                parameters={"commit_sha": commit_sha} if commit_sha else None
            )
            triggered_jobs.append({"job_id": job.id, "build_id": build.id})
        except Exception as e:
            print(f"Failed to trigger job {job.id}: {e}")

    return {"status": "success", "triggered": triggered_jobs}
