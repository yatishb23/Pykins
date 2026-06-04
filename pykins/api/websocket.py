"""WebSocket endpoints — real-time build log streaming and system events."""

import asyncio
import json
from datetime import datetime, timezone

from fastapi import APIRouter, WebSocket, WebSocketDisconnect

from pykins.engine.log_streamer import log_hub

router = APIRouter(tags=["websocket"])


# System event subscribers
_event_subscribers: list[WebSocket] = []


async def broadcast_event(event_type: str, data: dict) -> None:
    """Broadcast a system event to all connected WebSocket clients."""
    message = json.dumps({
        "type": event_type,
        "data": data,
        "timestamp": datetime.now(timezone.utc).isoformat(),
    })
    disconnected = []
    for ws in _event_subscribers:
        try:
            await ws.send_text(message)
        except Exception:
            disconnected.append(ws)
    for ws in disconnected:
        _event_subscribers.remove(ws)


@router.websocket("/ws/builds/{build_id}/log")
async def build_log_stream(websocket: WebSocket, build_id: int):
    """
    Stream build logs in real-time via WebSocket.

    Sends existing log lines first (catch-up), then streams new lines as they arrive.
    """
    await websocket.accept()

    streamer = log_hub.get_streamer(build_id)

    if not streamer:
        # Build is not actively running, send historical log
        await websocket.send_json({
            "type": "info",
            "message": "Build is not currently streaming. Fetching historical log...",
        })
        # Try to read from file
        from pykins.database import async_session
        from pykins.services.build_service import get_build_log
        async with async_session() as session:
            log_text, total = await get_build_log(session, build_id)
            if log_text:
                for line in log_text.split("\n"):
                    await websocket.send_json({"type": "log", "line": line})
            await websocket.send_json({"type": "complete", "total_lines": total})
        try:
            await websocket.close()
        except Exception:
            pass
        return

    # Send existing lines (catch-up)
    existing_lines = streamer.get_lines(0)
    for line in existing_lines:
        await websocket.send_json({"type": "log", "line": line})

    # Subscribe to new lines
    queue: asyncio.Queue[str] = asyncio.Queue()

    async def on_new_line(line: str):
        await queue.put(line)

    streamer.subscribe(on_new_line)

    try:
        while True:
            try:
                # Wait for new log lines with a timeout
                line = await asyncio.wait_for(queue.get(), timeout=30.0)
                await websocket.send_json({"type": "log", "line": line})
            except asyncio.TimeoutError:
                # Send heartbeat to keep connection alive
                await websocket.send_json({"type": "heartbeat"})

                # Check if build is still streaming
                if not log_hub.get_streamer(build_id):
                    await websocket.send_json({"type": "complete"})
                    break
    except WebSocketDisconnect:
        pass
    except Exception:
        pass
    finally:
        streamer.unsubscribe(on_new_line)


@router.websocket("/ws/events")
async def system_events(websocket: WebSocket):
    """
    Stream system events in real-time.

    Events include: build_started, build_completed, build_failed, queue_updated
    """
    await websocket.accept()
    _event_subscribers.append(websocket)

    try:
        while True:
            # Keep connection alive, wait for client pings
            try:
                data = await asyncio.wait_for(websocket.receive_text(), timeout=60.0)
                if data == "ping":
                    await websocket.send_json({"type": "pong"})
            except asyncio.TimeoutError:
                await websocket.send_json({"type": "heartbeat"})
    except WebSocketDisconnect:
        pass
    except Exception:
        pass
    finally:
        if websocket in _event_subscribers:
            _event_subscribers.remove(websocket)
