"""Queue API router — view and manage the build queue."""

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.ext.asyncio import AsyncSession

from pykins.database import get_db
from pykins.services.queue_service import build_queue
from pykins.services import build_service

router = APIRouter(prefix="/api/queue", tags=["queue"])


@router.get("")
async def get_queue_status():
    """Get the current build queue status."""
    return build_queue.get_queue_status()


@router.delete("/{build_id}")
async def cancel_queued_build(build_id: int, db: AsyncSession = Depends(get_db)):
    """Cancel a queued (not yet running) build."""
    cancelled = await build_queue.cancel_queued(build_id)
    if cancelled:
        await build_service.abort_build_by_id(db, build_id)
        return {"message": "Build cancelled", "build_id": build_id}
    raise HTTPException(status_code=400, detail="Build not found in queue or already running")


@router.get("/stats")
async def get_queue_stats():
    """Get queue statistics."""
    status = build_queue.get_queue_status()
    return {
        "pending": status["pending_count"],
        "running": status["running_count"],
        "max_executors": status["max_executors"],
        "available_executors": status["available_executors"],
        "utilization_pct": round(
            status["running_count"] / status["max_executors"] * 100, 1
        ) if status["max_executors"] > 0 else 0,
    }
