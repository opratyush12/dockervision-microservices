# events.py
from fastapi import APIRouter, WebSocket, WebSocketDisconnect
import asyncio
import json

from app.docker.client import get_docker_client

router = APIRouter()


@router.websocket("/ws/events")
async def docker_events(ws: WebSocket):
    client = get_docker_client()
    await ws.accept()

    loop = asyncio.get_event_loop()
    try:
        event_gen = await loop.run_in_executor(
            None, lambda: client.api.events(decode=True)
        )

        async def stream():
            for event in event_gen:
                try:
                    await ws.send_json(event)
                except Exception:
                    break

        await asyncio.wait_for(stream(), timeout=86400)
    except WebSocketDisconnect:
        pass
    except Exception:
        pass
    finally:
        try:
            await ws.close()
        except Exception:
            pass
