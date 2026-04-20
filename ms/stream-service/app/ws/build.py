from fastapi import APIRouter, WebSocket, WebSocketDisconnect, UploadFile, File, Depends
import asyncio
import json
import uuid
import tarfile
import io

from app.docker.client import get_docker_client
from app.dependencies import require_operator
from app.models.user import User

router = APIRouter()

# In-memory build registry
_build_sessions = {}


@router.websocket("/ws/build/{build_id}")
async def build_stream(ws: WebSocket, build_id: str):
    await ws.accept()
    queue = asyncio.Queue()
    _build_sessions[build_id] = queue

    try:
        while True:
            try:
                item = await asyncio.wait_for(queue.get(), timeout=300)
                if item is None:
                    break
                await ws.send_json(item)
            except asyncio.TimeoutError:
                break
            except WebSocketDisconnect:
                break
    finally:
        _build_sessions.pop(build_id, None)
        try:
            await ws.close()
        except Exception:
            pass
