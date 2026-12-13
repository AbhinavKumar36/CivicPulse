from datetime import datetime, timezone
import json
from typing import Any

import anyio
from fastapi import WebSocket


class ConnectionManager:
    def __init__(self) -> None:
        self.active_connections: list[WebSocket] = []

    async def connect(self, websocket: WebSocket) -> None:
        await websocket.accept()
        self.active_connections.append(websocket)

    def disconnect(self, websocket: WebSocket) -> None:
        if websocket in self.active_connections:
            self.active_connections.remove(websocket)

    async def broadcast(self, event_type: str, payload: dict[str, Any]) -> None:
        if not self.active_connections:
            return
        message = json.dumps(
            {
                "event": event_type,
                "timestamp": datetime.now(timezone.utc).isoformat(),
                "payload": payload,
            }
        )
        dead: list[WebSocket] = []
        for ws in list(self.active_connections):
            try:
                await ws.send_text(message)
            except Exception:
                dead.append(ws)
        for ws in dead:
            self.disconnect(ws)


ws_manager = ConnectionManager()


def broadcast_event_sync(event_type: str, payload: dict[str, Any]) -> None:
    """Safely broadcast from sync FastAPI worker threads after DB commit."""
    if not ws_manager.active_connections:
        return
    try:
        anyio.from_thread.run(ws_manager.broadcast, event_type, payload)
    except Exception:
        # Safe no-op if called outside an active AnyIO portal
        pass
