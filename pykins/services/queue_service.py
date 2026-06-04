"""Queue service — manages the build queue and executor pool."""

import asyncio
import logging
from dataclasses import dataclass
from datetime import datetime, timezone

from pykins.config import settings
from pykins.engine.executor import execute_build

logger = logging.getLogger(__name__)


@dataclass
class QueueItem:
    """An item in the build queue."""
    build_id: int
    job_id: int
    job_name: str
    build_number: int
    enqueued_at: datetime


class BuildQueue:
    """
    Manages the build queue and dispatches builds to the executor pool.

    Uses asyncio.Queue for the queue and asyncio.Semaphore to limit
    concurrent executions to MAX_EXECUTORS.
    """

    def __init__(self, max_executors: int = None):
        self._queue: asyncio.Queue[QueueItem] = asyncio.Queue()
        self._max_executors = max_executors or settings.MAX_EXECUTORS
        self._semaphore = asyncio.Semaphore(self._max_executors)
        self._running: dict[int, QueueItem] = {}
        self._pending: list[QueueItem] = []
        self._consumer_task: asyncio.Task | None = None
        self._active = False

    async def start(self) -> None:
        """Start the queue consumer background task."""
        self._active = True
        self._consumer_task = asyncio.create_task(self._consumer())
        logger.info(
            f"Build queue started with {self._max_executors} max executors"
        )

    async def stop(self) -> None:
        """Stop the queue consumer gracefully."""
        self._active = False
        if self._consumer_task:
            self._consumer_task.cancel()
            try:
                await self._consumer_task
            except asyncio.CancelledError:
                pass
        logger.info("Build queue stopped")

    async def enqueue(self, build_id: int, job_id: int, job_name: str, build_number: int) -> None:
        """Add a build to the queue."""
        item = QueueItem(
            build_id=build_id,
            job_id=job_id,
            job_name=job_name,
            build_number=build_number,
            enqueued_at=datetime.now(timezone.utc),
        )
        self._pending.append(item)
        await self._queue.put(item)
        logger.info(f"Build {build_id} enqueued (job={job_name} #{build_number})")

    async def cancel_queued(self, build_id: int) -> bool:
        """Cancel a queued (not yet running) build."""
        for item in self._pending:
            if item.build_id == build_id:
                self._pending.remove(item)
                return True
        return False

    def get_queue_status(self) -> dict:
        """Get current queue status."""
        return {
            "pending": [
                {
                    "build_id": item.build_id,
                    "job_id": item.job_id,
                    "job_name": item.job_name,
                    "build_number": item.build_number,
                    "enqueued_at": item.enqueued_at.isoformat(),
                }
                for item in self._pending
            ],
            "running": [
                {
                    "build_id": item.build_id,
                    "job_id": item.job_id,
                    "job_name": item.job_name,
                    "build_number": item.build_number,
                    "enqueued_at": item.enqueued_at.isoformat(),
                }
                for item in self._running.values()
            ],
            "pending_count": len(self._pending),
            "running_count": len(self._running),
            "max_executors": self._max_executors,
            "available_executors": self._max_executors - len(self._running),
        }

    async def _consumer(self) -> None:
        """Background task that continuously dequeues and dispatches builds."""
        while self._active:
            try:
                item = await asyncio.wait_for(self._queue.get(), timeout=1.0)
            except asyncio.TimeoutError:
                continue
            except asyncio.CancelledError:
                break

            # Check if the build was cancelled while waiting
            if item not in self._pending:
                continue

            self._pending.remove(item)

            # Wait for an available executor slot
            await self._semaphore.acquire()

            # Dispatch the build
            self._running[item.build_id] = item
            asyncio.create_task(self._run_build(item))

    async def _run_build(self, item: QueueItem) -> None:
        """Execute a build and clean up when done."""
        try:
            logger.info(f"Executing build {item.build_id} (job={item.job_name} #{item.build_number})")
            await execute_build(item.build_id)
        except Exception as e:
            logger.error(f"Build {item.build_id} failed with error: {e}")
        finally:
            self._running.pop(item.build_id, None)
            self._semaphore.release()
            logger.info(f"Build {item.build_id} completed")


# Global singleton
build_queue = BuildQueue()
