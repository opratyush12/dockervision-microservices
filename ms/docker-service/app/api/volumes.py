from fastapi import APIRouter, Depends, Query, Request
from fastapi.responses import StreamingResponse
from typing import Optional
import json

from app.dependencies import get_current_user, require_operator, get_docker_client
from app.models.user import User
from app.schemas.network import VolumeCreateRequest
from app.docker.exceptions import handle_docker_error

router = APIRouter()

WORKSPACE_LABEL = "dv.workspace"


def get_workspace_id(request: Request) -> Optional[str]:
    return request.headers.get("x-workspace-id")


@router.get("")
async def list_volumes(
    request: Request,
    filters: Optional[str] = Query(None),
    current_user: User = Depends(get_current_user),
    client=Depends(get_docker_client),
):
    try:
        workspace_id = get_workspace_id(request)
        filter_dict = json.loads(filters) if filters else {}

        # Filter volumes by workspace label
        if workspace_id:
            existing_labels = filter_dict.get("label", [])
            if isinstance(existing_labels, str):
                existing_labels = [existing_labels]
            existing_labels.append(f"{WORKSPACE_LABEL}={workspace_id}")
            filter_dict["label"] = existing_labels

        result = client.api.volumes(filters=filter_dict if filter_dict else {})
        volumes = result.get("Volumes") or []
        return [
            {
                "name": v.get("Name", ""),
                "driver": v.get("Driver", "local"),
                "mountpoint": v.get("Mountpoint", ""),
                "created_at": v.get("CreatedAt"),
                "labels": v.get("Labels") or {},
                "options": v.get("Options") or {},
                "scope": v.get("Scope", "local"),
            }
            for v in volumes
        ]
    except Exception as e:
        raise handle_docker_error(e)


@router.post("/create")
async def create_volume(
    request: Request,
    body: VolumeCreateRequest,
    current_user: User = Depends(require_operator),
    client=Depends(get_docker_client),
):
    try:
        workspace_id = get_workspace_id(request)

        # Merge workspace label into volume labels
        labels = dict(body.labels or {})
        if workspace_id:
            labels[WORKSPACE_LABEL] = workspace_id
            labels["dv.created_by"] = current_user.username

        vol = client.api.create_volume(
            name=body.name,
            driver=body.driver,
            driver_opts=body.driver_opts,
            labels=labels,
        )
        return vol
    except Exception as e:
        raise handle_docker_error(e)


@router.get("/{volume_name}/inspect")
async def inspect_volume(
    volume_name: str,
    current_user: User = Depends(get_current_user),
    client=Depends(get_docker_client),
):
    try:
        return client.api.inspect_volume(volume_name)
    except Exception as e:
        raise handle_docker_error(e)


@router.delete("/prune")
async def prune_volumes(
    request: Request,
    current_user: User = Depends(require_operator),
    client=Depends(get_docker_client),
):
    try:
        workspace_id = get_workspace_id(request)
        filters = {}
        if workspace_id:
            filters["label"] = [f"{WORKSPACE_LABEL}={workspace_id}"]
        result = client.api.prune_volumes(filters=filters if filters else None)
        return {
            "volumes_deleted": result.get("VolumesDeleted") or [],
            "space_reclaimed": result.get("SpaceReclaimed", 0),
        }
    except Exception as e:
        raise handle_docker_error(e)


@router.delete("/{volume_name}")
async def remove_volume(
    volume_name: str,
    force: bool = Query(False),
    current_user: User = Depends(require_operator),
    client=Depends(get_docker_client),
):
    try:
        client.api.remove_volume(volume_name, force=force)
        return {"status": "removed"}
    except Exception as e:
        raise handle_docker_error(e)


@router.get("/{volume_name}/files")
async def browse_volume_files(
    volume_name: str,
    path: str = Query("/"),
    current_user: User = Depends(get_current_user),
    client=Depends(get_docker_client),
):
    """Browse volume files using a temporary alpine container."""
    container = None
    try:
        container = client.containers.run(
            "alpine:latest",
            command=["sh", "-c", f"find {path} -maxdepth 1 -printf '%y %s %T@ %p\\n' 2>/dev/null || ls -la {path}"],
            volumes={volume_name: {"bind": "/data", "mode": "ro"}},
            remove=False,
            detach=False,
        )
        output = container.decode("utf-8") if isinstance(container, bytes) else ""
        return {"path": path, "output": output}
    except Exception as e:
        raise handle_docker_error(e)
    finally:
        if container and hasattr(container, "remove"):
            try:
                container.remove(force=True)
            except Exception:
                pass