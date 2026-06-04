"""Real-time log streaming — writes to file and broadcasts to WebSocket clients."""

import asyncio
from pathlib import Path
from typing import Callable, Awaitable

import aiofiles


class LogStreamer:
    """
    Manages build log output: writes to disk and broadcasts to WebSocket subscribers.

    Each build gets its own LogStreamer instance. Lines are appended to both the
    log file and an in-memory buffer for catch-up on late subscribers.
    """

    def __init__(self, log_path: Path):
        self.log_path = log_path
        self._lines: list[str] = []
        self._subscribers: list[Callable[[str], Awaitable[None]]] = []
        self._lock = asyncio.Lock()
        self._file_handle = None

    async def start(self) -> None:
        """Open the log file for writing."""
        self.log_path.parent.mkdir(parents=True, exist_ok=True)
        self._file_handle = await aiofiles.open(self.log_path, mode="w", encoding="utf-8")

    async def stop(self) -> None:
        """Close the log file."""
        if self._file_handle:
            await self._file_handle.close()
            self._file_handle = None

    async def write_line(self, line: str) -> None:
        """
        Write a line to the log file and broadcast to all subscribers.

        Args:
            line: The log line to write.
        """
        async with self._lock:
            self._lines.append(line)

            # Write to file
            if self._file_handle:
                await self._file_handle.write(line + "\n")
                await self._file_handle.flush()

            # Broadcast to subscribers
            for callback in self._subscribers:
                try:
                    await callback(line)
                except Exception:
                    pass  # Don't let a bad subscriber break the build

    def subscribe(self, callback: Callable[[str], Awaitable[None]]) -> None:
        """Add a subscriber that receives new log lines."""
        self._subscribers.append(callback)

    def unsubscribe(self, callback: Callable[[str], Awaitable[None]]) -> None:
        """Remove a subscriber."""
        try:
            self._subscribers.remove(callback)
        except ValueError:
            pass

    def get_lines(self, offset: int = 0) -> list[str]:
        """
        Get log lines starting from a byte/line offset.

        Args:
            offset: Line index to start from (0-based).

        Returns:
            List of log lines from offset onwards.
        """
        return self._lines[offset:]

    @property
    def line_count(self) -> int:
        """Number of lines written so far."""
        return len(self._lines)

    @property
    def full_log(self) -> str:
        """Get the complete log as a single string."""
        return "\n".join(self._lines)


class LogHub:
    """
    Central hub managing LogStreamer instances for all active builds.

    Provides lookup by build_id for WebSocket connections to subscribe.
    """

    def __init__(self):
        self._streamers: dict[int, LogStreamer] = {}

    def create_streamer(self, build_id: int, log_path: Path) -> LogStreamer:
        """Create and register a new LogStreamer for a build."""
        streamer = LogStreamer(log_path)
        self._streamers[build_id] = streamer
        return streamer

    def get_streamer(self, build_id: int) -> LogStreamer | None:
        """Get the active LogStreamer for a build, if any."""
        return self._streamers.get(build_id)

    def remove_streamer(self, build_id: int) -> None:
        """Remove and clean up a build's LogStreamer."""
        self._streamers.pop(build_id, None)

    @property
    def active_builds(self) -> list[int]:
        """List of build IDs with active log streamers."""
        return list(self._streamers.keys())


# Global singleton
log_hub = LogHub()
