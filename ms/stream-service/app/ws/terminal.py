import asyncio
import json
import os
import queue
import threading
from fastapi import APIRouter, WebSocket, WebSocketDisconnect
import docker

router = APIRouter()

DOCKER_HOST = os.environ.get("DOCKER_HOST", "tcp://host.docker.internal:2375")
CHUNK_SIZE = 4096


def get_client():
    return docker.DockerClient(base_url=DOCKER_HOST, timeout=10)


async def _proxy(ws: WebSocket, client, container_id: str, cmd: list):
    """
    Proxy bytes between WebSocket and Docker exec socket.
    Uses a dedicated reader thread with a queue so Docker output
    is forwarded immediately with zero artificial delay.
    """
    loop = asyncio.get_event_loop()
    out_q = asyncio.Queue()
    stop = threading.Event()

    exec_id = client.api.exec_create(
        container_id,
        cmd=cmd,
        stdin=True,
        tty=True,
        stdout=True,
        stderr=True,
    )

    sock = client.api.exec_start(
        exec_id["Id"],
        detach=False,
        tty=True,
        socket=True,
    )
    raw = sock._sock
    raw.setblocking(True)  # blocking is fine — reader is on its own thread

    def reader_thread():
        """Dedicated thread: blocking reads, zero latency."""
        try:
            while not stop.is_set():
                try:
                    data = raw.recv(CHUNK_SIZE)
                    if not data:
                        break
                    # Thread-safe: put into asyncio queue via call_soon_threadsafe
                    loop.call_soon_threadsafe(out_q.put_nowait, data)
                except OSError:
                    break
        finally:
            loop.call_soon_threadsafe(out_q.put_nowait, None)  # sentinel

    t = threading.Thread(target=reader_thread, daemon=True)
    t.start()

    async def forward_output():
        """Send Docker output to browser as fast as it arrives."""
        while True:
            data = await out_q.get()
            if data is None:
                break
            try:
                await ws.send_bytes(data)
            except Exception:
                break

    async def forward_input():
        """Forward browser keystrokes to Docker immediately."""
        while True:
            try:
                msg = await ws.receive()
                if "bytes" in msg and msg["bytes"]:
                    raw.send(msg["bytes"])
                elif "text" in msg and msg["text"]:
                    try:
                        cmd_msg = json.loads(msg["text"])
                        if cmd_msg.get("action") == "resize":
                            try:
                                client.api.exec_resize(
                                    exec_id["Id"],
                                    height=cmd_msg.get("rows", 24),
                                    width=cmd_msg.get("cols", 80),
                                )
                            except Exception:
                                pass
                    except json.JSONDecodeError:
                        raw.send(msg["text"].encode())
            except WebSocketDisconnect:
                break
            except Exception:
                break

    try:
        done, pending = await asyncio.wait(
            [
                asyncio.create_task(forward_output()),
                asyncio.create_task(forward_input()),
            ],
            return_when=asyncio.FIRST_COMPLETED,
        )
        for task in pending:
            task.cancel()
    finally:
        stop.set()
        try:
            raw.close()
        except Exception:
            pass
        t.join(timeout=2)


@router.websocket("/ws/terminal/{container_id}")
async def exec_terminal(ws: WebSocket, container_id: str):
    """Interactive exec terminal — zero-latency PTY proxy."""
    await ws.accept()
    try:
        client = get_client()

        # Detect shell
        try:
            result = client.containers.get(container_id).exec_run(
                ["sh", "-c", "command -v bash || command -v sh"],
                demux=False,
            )
            shell = result.output.decode().strip().split("\n")[0] if result.exit_code == 0 else "/bin/sh"
        except Exception:
            shell = "/bin/sh"

        await _proxy(ws, client, container_id, [shell])

    except WebSocketDisconnect:
        pass
    except Exception as e:
        try:
            await ws.send_bytes(f"\r\n\x1b[31m[Error: {e}]\x1b[0m\r\n".encode())
        except Exception:
            pass
    finally:
        try:
            await ws.close()
        except Exception:
            pass


@router.websocket("/ws/host-terminal")
async def host_terminal(ws: WebSocket):
    """
    Host-level Docker terminal using docker:cli image.
    Full docker commands available via TCP to host daemon.
    """
    await ws.accept()
    loop = asyncio.get_event_loop()
    container = None

    try:
        client = get_client()

        await ws.send_bytes(b"\r\n\x1b[36mStarting Docker CLI shell\x1b[0m\r\n")

        # Pull docker:cli if missing
        try:
            client.images.get("docker:cli")
        except docker.errors.ImageNotFound:
            await ws.send_bytes(b"\x1b[33mPulling docker:cli (one-time, ~50MB)...\x1b[0m\r\n")
            await loop.run_in_executor(None, lambda: client.images.pull("docker:cli"))

        container = await loop.run_in_executor(
            None,
            lambda: client.containers.run(
                "docker:cli",
                command=["/bin/sh"],
                stdin_open=True,
                tty=True,
                detach=True,
                remove=True,
                environment={"DOCKER_HOST": DOCKER_HOST},
                name=f"dv-shell-{id(ws) % 99999}",
            ),
        )

        await ws.send_bytes(
            b"\x1b[32mConnected. Docker CLI ready.\x1b[0m\r\n"
            b"\x1b[90mTry: docker ps  |  docker images  |  docker stats --no-stream\x1b[0m\r\n\r\n"
        )

        await _proxy(ws, client, container.id, ["/bin/sh"])

    except WebSocketDisconnect:
        pass
    except Exception as e:
        try:
            await ws.send_bytes(f"\r\n\x1b[31m[Terminal error: {e}]\x1b[0m\r\n".encode())
        except Exception:
            pass
    finally:
        if container:
            try:
                container.stop(timeout=2)
            except Exception:
                pass
        try:
            await ws.close()
        except Exception:
            pass