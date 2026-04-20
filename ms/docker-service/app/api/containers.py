from fastapi import APIRouter, Depends, HTTPException, Query, Request
from fastapi.responses import StreamingResponse
from typing import Optional, List
import asyncio
import json

from app.dependencies import get_current_user, require_operator, get_docker_client
from app.models.user import User
from app.schemas.container import (
    ContainerCreateRequest, ExecCreateRequest, ExecRunRequest, BatchActionRequest
)
from app.docker.formatter import format_container
from app.docker.exceptions import handle_docker_error
import docker.errors

router = APIRouter()

WORKSPACE_LABEL = "dv.workspace"


def get_workspace_id(request: Request) -> Optional[str]:
    return request.headers.get("x-workspace-id")


def _workspace_labels(workspace_id: Optional[str], username: str = "") -> dict:
    labels = {}
    if workspace_id:
        labels[WORKSPACE_LABEL] = workspace_id
    if username:
        labels["dv.created_by"] = username
    return labels


@router.get("")
async def list_containers(
    request: Request,
    all: bool = Query(True),
    filters: Optional[str] = Query(None),
    limit: int = Query(100),
    offset: int = Query(0),
    current_user: User = Depends(get_current_user),
    client=Depends(get_docker_client),
):
    try:
        workspace_id = get_workspace_id(request)
        filter_dict = json.loads(filters) if filters else {}

        # Always filter strictly by workspace label
        if workspace_id:
            existing_labels = filter_dict.get("label", [])
            if isinstance(existing_labels, str):
                existing_labels = [existing_labels]
            existing_labels.append(f"{WORKSPACE_LABEL}={workspace_id}")
            filter_dict["label"] = existing_labels

        containers = client.containers.list(all=all, filters=filter_dict if filter_dict else None)
        result = []
        for c in containers[offset:offset + limit]:
            try:
                raw = client.api.inspect_container(c.id)
                result.append(format_container(raw))
            except Exception:
                continue
        return result
    except Exception as e:
        raise handle_docker_error(e)


@router.get("/{container_id}")
async def get_container(
    container_id: str,
    current_user: User = Depends(get_current_user),
    client=Depends(get_docker_client),
):
    try:
        raw = client.api.inspect_container(container_id)
        return format_container(raw)
    except Exception as e:
        raise handle_docker_error(e)


@router.get("/{container_id}/inspect")
async def inspect_container(
    container_id: str,
    current_user: User = Depends(get_current_user),
    client=Depends(get_docker_client),
):
    try:
        return client.api.inspect_container(container_id)
    except Exception as e:
        raise handle_docker_error(e)


@router.post("/create")
async def create_container(
    request: Request,
    body: ContainerCreateRequest,
    current_user: User = Depends(require_operator),
    client=Depends(get_docker_client),
):
    try:
        workspace_id = get_workspace_id(request)
        labels = {**body.labels, **_workspace_labels(workspace_id, current_user.username)}

        ports = {}
        port_bindings = {}
        for p in body.ports:
            key = f"{p.container_port}/{p.protocol}"
            ports[key] = {}
            port_bindings[key] = [{"HostIp": p.host_ip or "", "HostPort": p.host_port}]

        binds = []
        volumes = {}
        for v in body.volumes:
            volumes[v.destination] = {}
            binds.append(f"{v.source}:{v.destination}:{v.mode}")

        host_config = client.api.create_host_config(
            port_bindings=port_bindings if port_bindings else None,
            binds=binds if binds else None,
            restart_policy={"Name": body.restart_policy.name, "MaximumRetryCount": body.restart_policy.maximum_retry_count} if body.restart_policy else None,
            mem_limit=body.resources.get("memory") if body.resources else None,
            nano_cpus=body.resources.get("nanoCpus") if body.resources else None,
        )

        container = client.api.create_container(
            image=body.image,
            name=body.name or None,
            command=body.command or None,
            entrypoint=body.entrypoint or None,
            environment=body.env or None,
            ports=list(ports.keys()) or None,
            volumes=list(volumes.keys()) or None,
            host_config=host_config,
            hostname=body.hostname or None,
            labels=labels,
            detach=body.detach,
        )

        if body.detach:
            client.api.start(container["Id"])

        return {"id": container["Id"][:12], "full_id": container["Id"]}
    except Exception as e:
        raise handle_docker_error(e)


@router.post("/{container_id}/start")
async def start_container(container_id: str, current_user: User = Depends(require_operator), client=Depends(get_docker_client)):
    try:
        client.api.start(container_id)
        return {"status": "started"}
    except Exception as e:
        raise handle_docker_error(e)


@router.post("/{container_id}/stop")
async def stop_container(container_id: str, timeout: int = Query(10), current_user: User = Depends(require_operator), client=Depends(get_docker_client)):
    try:
        client.api.stop(container_id, timeout=timeout)
        return {"status": "stopped"}
    except Exception as e:
        raise handle_docker_error(e)


@router.post("/{container_id}/restart")
async def restart_container(container_id: str, timeout: int = Query(10), current_user: User = Depends(require_operator), client=Depends(get_docker_client)):
    try:
        client.api.restart(container_id, timeout=timeout)
        return {"status": "restarted"}
    except Exception as e:
        raise handle_docker_error(e)


@router.post("/{container_id}/pause")
async def pause_container(container_id: str, current_user: User = Depends(require_operator), client=Depends(get_docker_client)):
    try:
        client.api.pause(container_id)
        return {"status": "paused"}
    except Exception as e:
        raise handle_docker_error(e)


@router.post("/{container_id}/unpause")
async def unpause_container(container_id: str, current_user: User = Depends(require_operator), client=Depends(get_docker_client)):
    try:
        client.api.unpause(container_id)
        return {"status": "unpaused"}
    except Exception as e:
        raise handle_docker_error(e)


@router.post("/{container_id}/kill")
async def kill_container(container_id: str, signal: str = Query("SIGKILL"), current_user: User = Depends(require_operator), client=Depends(get_docker_client)):
    try:
        client.api.kill(container_id, signal=signal)
        return {"status": "killed"}
    except Exception as e:
        raise handle_docker_error(e)


@router.delete("/{container_id}")
async def remove_container(container_id: str, force: bool = Query(False), v: bool = Query(False), current_user: User = Depends(require_operator), client=Depends(get_docker_client)):
    try:
        client.api.remove_container(container_id, force=force, v=v)
        return {"status": "removed"}
    except Exception as e:
        raise handle_docker_error(e)


@router.post("/{container_id}/rename")
async def rename_container(container_id: str, body: dict, current_user: User = Depends(require_operator), client=Depends(get_docker_client)):
    try:
        client.api.rename(container_id, body["name"])
        return {"status": "renamed"}
    except Exception as e:
        raise handle_docker_error(e)


@router.get("/{container_id}/stats")
async def get_stats(container_id: str, current_user: User = Depends(get_current_user), client=Depends(get_docker_client)):
    try:
        loop = asyncio.get_event_loop()
        raw = await loop.run_in_executor(None, lambda: client.api.stats(container_id, stream=False))
        from app.docker.stats import normalise_stats
        return normalise_stats(raw, container_id)
    except Exception as e:
        raise handle_docker_error(e)


@router.get("/{container_id}/logs")
async def get_logs(container_id: str, tail: int = Query(200), timestamps: bool = Query(False), current_user: User = Depends(get_current_user), client=Depends(get_docker_client)):
    try:
        logs = client.api.logs(container_id, tail=tail, timestamps=timestamps, stream=False)
        if isinstance(logs, bytes):
            logs = logs.decode("utf-8", errors="replace")
        return {"logs": logs}
    except Exception as e:
        raise handle_docker_error(e)


@router.get("/{container_id}/diff")
async def container_diff(container_id: str, current_user: User = Depends(get_current_user), client=Depends(get_docker_client)):
    try:
        return {"changes": client.api.diff(container_id) or []}
    except Exception as e:
        raise handle_docker_error(e)


@router.get("/{container_id}/top")
async def container_top(container_id: str, ps_args: str = Query("aux"), current_user: User = Depends(get_current_user), client=Depends(get_docker_client)):
    try:
        return client.api.top(container_id, ps_args=ps_args)
    except Exception as e:
        raise handle_docker_error(e)


@router.get("/{container_id}/health")
async def get_health(container_id: str, current_user: User = Depends(get_current_user), client=Depends(get_docker_client)):
    try:
        raw = client.api.inspect_container(container_id)
        health = raw.get("State", {}).get("Health")
        if not health:
            return {"status": "none", "log": []}
        return {"status": health.get("Status", "none"), "failing_streak": health.get("FailingStreak", 0), "log": health.get("Log", [])}
    except Exception as e:
        raise handle_docker_error(e)


@router.post("/{container_id}/exec/create")
async def create_exec(container_id: str, body: ExecCreateRequest, current_user: User = Depends(require_operator), client=Depends(get_docker_client)):
    try:
        exec_id = client.api.exec_create(container_id, cmd=body.cmd, stdin=body.stdin, tty=body.tty, stdout=True, stderr=True, environment=body.env, workdir=body.workdir)
        return {"exec_id": exec_id["Id"]}
    except Exception as e:
        raise handle_docker_error(e)


@router.post("/{container_id}/exec/run")
async def run_exec(container_id: str, body: ExecRunRequest, current_user: User = Depends(require_operator), client=Depends(get_docker_client)):
    try:
        exec_id = client.api.exec_create(container_id, cmd=body.cmd, stdin=False, tty=body.tty, stdout=True, stderr=True)
        output = client.api.exec_start(exec_id["Id"], detach=False, tty=body.tty)
        inspect = client.api.exec_inspect(exec_id["Id"])
        return {"exit_code": inspect.get("ExitCode", 0), "output": output.decode("utf-8", errors="replace") if output else ""}
    except Exception as e:
        raise handle_docker_error(e)


@router.post("/batch")
async def batch_action(request: Request, body: BatchActionRequest, current_user: User = Depends(require_operator), client=Depends(get_docker_client)):
    results = []
    for cid in body.ids:
        try:
            opts = body.options or {}
            if body.action == "start": client.api.start(cid)
            elif body.action == "stop": client.api.stop(cid, timeout=opts.get("timeout", 10))
            elif body.action == "restart": client.api.restart(cid, timeout=opts.get("timeout", 10))
            elif body.action == "remove": client.api.remove_container(cid, force=opts.get("force", False))
            elif body.action == "pause": client.api.pause(cid)
            elif body.action == "unpause": client.api.unpause(cid)
            results.append({"id": cid, "success": True})
        except Exception as e:
            results.append({"id": cid, "success": False, "error": str(e)})
    return {"results": results}


@router.get("/{container_id}/export")
async def export_container(container_id: str, current_user: User = Depends(require_operator), client=Depends(get_docker_client)):
    try:
        stream = client.api.export(container_id)
        return StreamingResponse(stream, media_type="application/x-tar", headers={"Content-Disposition": f"attachment; filename={container_id}.tar"})
    except Exception as e:
        raise handle_docker_error(e)


@router.post("/{container_id}/commit")
async def commit_container(container_id: str, body: dict, current_user: User = Depends(require_operator), client=Depends(get_docker_client)):
    try:
        result = client.api.commit(container_id, repository=body.get("repo"), tag=body.get("tag", "latest"), message=body.get("message", ""), author=body.get("author", ""))
        return {"image_id": result.get("Id", "")}
    except Exception as e:
        raise handle_docker_error(e)