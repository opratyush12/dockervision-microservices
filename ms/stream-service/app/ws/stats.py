import asyncio
import json
import os
from fastapi import APIRouter, WebSocket, WebSocketDisconnect
import docker

from app.docker.stats import normalise_stats

router = APIRouter()


def get_client():
    host = os.environ.get("DOCKER_HOST", "tcp://host.docker.internal:2375")
    return docker.DockerClient(base_url=host)


@router.websocket("/ws/stats")
async def stats_all(ws: WebSocket):
    await ws.accept()
    loop = asyncio.get_event_loop()

    try:
        client = get_client()
    except Exception as e:
        await ws.send_json({"error": f"Docker connection failed: {e}"})
        await ws.close()
        return

    try:
        while True:
            try:
                containers = await loop.run_in_executor(
                    None, lambda: client.containers.list()
                )
            except Exception:
                await asyncio.sleep(3)
                continue

            for c in containers:
                try:
                    raw = await loop.run_in_executor(
                        None, lambda cid=c.id: client.api.stats(cid, stream=False)
                    )
                    stat = normalise_stats(raw, c.name)
                    await ws.send_json(stat)
                except Exception:
                    continue

            await asyncio.sleep(2)

    except WebSocketDisconnect:
        pass
    except Exception:
        pass


@router.websocket("/ws/stats/{container_id}")
async def stats_single(ws: WebSocket, container_id: str):
    await ws.accept()
    loop = asyncio.get_event_loop()

    try:
        client = get_client()
    except Exception as e:
        await ws.send_json({"error": str(e)})
        await ws.close()
        return

    try:
        while True:
            try:
                raw = await loop.run_in_executor(
                    None, lambda: client.api.stats(container_id, stream=False)
                )
                stat = normalise_stats(raw, container_id)
                await ws.send_json(stat)
            except Exception as e:
                await ws.send_json({"error": str(e)})
                break
            await asyncio.sleep(2)
    except WebSocketDisconnect:
        pass
