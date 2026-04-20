import asyncio
import os
from fastapi import APIRouter, WebSocket, WebSocketDisconnect
import docker

router = APIRouter()


def get_client():
    host = os.environ.get("DOCKER_HOST", "tcp://host.docker.internal:2375")
    return docker.DockerClient(base_url=host)


@router.websocket("/ws/logs/{container_id}")
async def log_stream(ws: WebSocket, container_id: str):
    await ws.accept()
    loop = asyncio.get_event_loop()
    queue: asyncio.Queue = asyncio.Queue(maxsize=1000)
    stop_event = asyncio.Event()

    tail = 200
    timestamps = False

    # Read optional config from browser (tail lines, timestamps)
    try:
        msg = await asyncio.wait_for(ws.receive_json(), timeout=2.0)
        tail = int(msg.get("tail", 200))
        timestamps = bool(msg.get("timestamps", False))
    except Exception:
        pass

    def reader_thread():
        """
        Runs in a separate OS thread.
        Blocks on Docker log socket and pushes lines into asyncio queue.
        """
        try:
            client = get_client()
            log_gen = client.api.logs(
                container_id,
                stream=True,
                follow=True,
                timestamps=timestamps,
                tail=tail,
            )
            for chunk in log_gen:
                if stop_event.is_set():
                    break
                if isinstance(chunk, bytes):
                    line = chunk.decode("utf-8", errors="replace").rstrip()
                else:
                    line = str(chunk).rstrip()
                if line:
                    try:
                        loop.call_soon_threadsafe(queue.put_nowait, {"line": line})
                    except Exception:
                        break
        except Exception as e:
            try:
                loop.call_soon_threadsafe(
                    queue.put_nowait, {"error": str(e)}
                )
            except Exception:
                pass
        finally:
            # Sentinel — tells the async sender the stream is done
            try:
                loop.call_soon_threadsafe(queue.put_nowait, None)
            except Exception:
                pass

    # Start blocking reader in thread pool — does NOT block event loop
    loop.run_in_executor(None, reader_thread)

    try:
        while True:
            # 60s timeout — if no output for 60s, send a keepalive
            try:
                item = await asyncio.wait_for(queue.get(), timeout=60.0)
            except asyncio.TimeoutError:
                await ws.send_json({"line": "[no output for 60s — stream still open]"})
                continue

            if item is None:
                # Stream ended naturally (container stopped)
                await ws.send_json({"line": "[container log stream ended]"})
                break

            await ws.send_json(item)

    except WebSocketDisconnect:
        pass
    except Exception as e:
        try:
            await ws.send_json({"error": str(e)})
        except Exception:
            pass
    finally:
        stop_event.set()
        try:
            await ws.close()
        except Exception:
            pass