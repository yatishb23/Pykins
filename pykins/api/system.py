"""System API router — health checks, system info, and dashboard stats."""

import time
from datetime import datetime, timezone

from fastapi import APIRouter, Depends
from sqlalchemy.ext.asyncio import AsyncSession

from pykins.config import settings
from pykins.database import get_db
from pykins.services import build_service
from pykins.services.queue_service import build_queue

router = APIRouter(prefix="/api/system", tags=["system"])

_start_time = time.time()


@router.get("/info")
async def system_info():
    """Get system information."""
    uptime_seconds = int(time.time() - _start_time)
    return {
        "name": settings.APP_NAME,
        "version": settings.APP_VERSION,
        "uptime_seconds": uptime_seconds,
        "uptime_human": _format_uptime(uptime_seconds),
        "max_executors": settings.MAX_EXECUTORS,
        "debug": settings.DEBUG,
        "server_time": datetime.now(timezone.utc).isoformat(),
    }


@router.get("/health")
async def health_check():
    """Health check endpoint."""
    return {
        "status": "healthy",
        "timestamp": datetime.now(timezone.utc).isoformat(),
    }


@router.get("/stats")
async def dashboard_stats(db: AsyncSession = Depends(get_db)):
    """Get aggregated statistics for the dashboard."""
    stats = await build_service.get_dashboard_stats(db)
    queue_status = build_queue.get_queue_status()
    stats["queue_depth"] = queue_status["pending_count"]
    stats["executors_busy"] = queue_status["running_count"]
    stats["executors_total"] = queue_status["max_executors"]
    return stats


def _format_uptime(seconds: int) -> str:
    """Format seconds into a human-readable uptime string."""
    days, remainder = divmod(seconds, 86400)
    hours, remainder = divmod(remainder, 3600)
    minutes, secs = divmod(remainder, 60)
    parts = []
    if days:
        parts.append(f"{days}d")
    if hours:
        parts.append(f"{hours}h")
    if minutes:
        parts.append(f"{minutes}m")
    parts.append(f"{secs}s")
    return " ".join(parts)
