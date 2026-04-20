from fastapi import APIRouter, Depends, Query, UploadFile, File, HTTPException, Request
from fastapi.responses import StreamingResponse
from typing import Optional
import json
import asyncio

from app.dependencies import get_current_user, require_operator, get_docker_client
from app.models.user import User
from app.schemas.image import ImagePullRequest, ImageTagRequest, ImagePushRequest
from app.docker.exceptions import handle_docker_error
import docker.errors

router = APIRouter()

WORKSPACE_LABEL = "dv.workspace"


def get_workspace_id(request: Request) -> Optional[str]:
    return request.headers.get("x-workspace-id")


def _workspace_labels(workspace_id: Optional[str]) -> dict:
    if workspace_id:
        return {WORKSPACE_LABEL: workspace_id}
    return {}


@router.get("")
async def list_images(
    request: Request,
    all: bool = Query(False),
    filters: Optional[str] = Query(None),
    current_user: User = Depends(get_current_user),
    client=Depends(get_docker_client),
):
    try:
        workspace_id = get_workspace_id(request)
        filter_dict = json.loads(filters) if filters else {}

        # Filter images by workspace label when workspace is active
        if workspace_id:
            existing_labels = filter_dict.get("label", [])
            if isinstance(existing_labels, str):
                existing_labels = [existing_labels]
            existing_labels.append(f"{WORKSPACE_LABEL}={workspace_id}")
            filter_dict["label"] = existing_labels

        images = client.api.images(all=all, filters=filter_dict if filter_dict else {})
        result = []
        for img in images:
            result.append({
                "id": img["Id"].replace("sha256:", "")[:12],
                "full_id": img["Id"],
                "tags": img.get("RepoTags") or [],
                "created": img.get("Created"),
                "size": img.get("Size", 0),
                "virtual_size": img.get("VirtualSize", 0),
                "labels": img.get("Labels") or {},
                "parent_id": img.get("ParentId", ""),
            })
        return result
    except Exception as e:
        raise handle_docker_error(e)


@router.get("/search")
async def search_images(
    term: str = Query(...),
    limit: int = Query(25),
    current_user: User = Depends(get_current_user),
    client=Depends(get_docker_client),
):
    try:
        results = client.api.search(term)
        return results[:limit]
    except Exception as e:
        raise handle_docker_error(e)


@router.get("/{image_id}/usage")
async def image_usage(
    image_id: str,
    request: Request,
    current_user: User = Depends(get_current_user),
    client=Depends(get_docker_client),
):
    """Check which containers (including stopped) are using this image."""
    try:
        workspace_id = get_workspace_id(request)
        filters = {}
        if workspace_id:
            filters["label"] = [f"{WORKSPACE_LABEL}={workspace_id}"]

        all_containers = client.containers.list(all=True, filters=filters if filters else None)
        using = []
        for c in all_containers:
            try:
                raw = client.api.inspect_container(c.id)
                img = raw.get("Image", "")
                cfg_img = raw.get("Config", {}).get("Image", "")
                if (image_id in img or image_id in cfg_img or
                        any(image_id in (t or "") for t in (c.image.tags or []))):
                    using.append({
                        "id": c.id[:12],
                        "name": c.name,
                        "state": c.status,
                    })
            except Exception:
                continue
        return {"containers": using, "in_use": len(using) > 0}
    except Exception as e:
        raise handle_docker_error(e)


@router.post("/pull/simple")
async def pull_image_simple(
    request: Request,
    body: ImagePullRequest,
    current_user: User = Depends(require_operator),
    client=Depends(get_docker_client),
):
    """Pull and tag image with workspace label."""
    workspace_id = get_workspace_id(request)
    loop = asyncio.get_event_loop()
    try:
        image = await loop.run_in_executor(
            None,
            lambda: client.images.pull(body.image, tag=body.tag or "latest")
        )
        # Tag the image with workspace label by adding a label via commit trick
        # Docker doesn't support adding labels to existing images directly.
        # Instead we track pulled images per workspace in image labels at pull time
        # using a temporary container commit approach.
        if workspace_id:
            try:
                # Create a no-op container from the image, commit with workspace label
                temp = client.containers.create(
                    f"{body.image}:{body.tag or 'latest'}",
                    labels={WORKSPACE_LABEL: workspace_id, "dv.source": f"{body.image}:{body.tag or 'latest'}"}
                )
                tag = f"{body.image}:{body.tag or 'latest'}"
                repo, t = tag.rsplit(":", 1) if ":" in tag else (tag, "latest")
                temp.commit(repository=repo, tag=t)
                temp.remove(force=True)
            except Exception:
                pass  # Don't fail the pull if labelling fails

        return {"status": "ok", "image": f"{body.image}:{body.tag or 'latest'}"}
    except docker.errors.APIError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except Exception as e:
        raise handle_docker_error(e)


@router.post("/pull")
async def pull_image(
    body: ImagePullRequest,
    current_user: User = Depends(require_operator),
    client=Depends(get_docker_client),
):
    """Streaming pull via SSE."""
    async def event_generator():
        loop = asyncio.get_event_loop()
        try:
            def do_pull():
                return list(client.api.pull(
                    body.image,
                    tag=body.tag or "latest",
                    stream=True,
                    decode=True,
                    platform=body.platform or None,
                ))
            events = await loop.run_in_executor(None, do_pull)
            for event in events:
                yield f"data: {json.dumps(event)}\n\n"
            yield f"data: {json.dumps({'status': 'done', 'image': f'{body.image}:{body.tag}'})}\n\n"
        except Exception as e:
            yield f"data: {json.dumps({'error': str(e)})}\n\n"

    return StreamingResponse(
        event_generator(),
        media_type="text/event-stream",
        headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"},
    )


@router.post("/load")
async def load_image(
    file: UploadFile = File(...),
    current_user: User = Depends(require_operator),
    client=Depends(get_docker_client),
):
    try:
        content = await file.read()
        client.api.load_image(content)
        return {"status": "loaded"}
    except Exception as e:
        raise handle_docker_error(e)


@router.get("/{image_id}/inspect")
async def inspect_image(
    image_id: str,
    current_user: User = Depends(get_current_user),
    client=Depends(get_docker_client),
):
    try:
        return client.api.inspect_image(image_id)
    except Exception as e:
        raise handle_docker_error(e)


@router.get("/{image_id}/history")
async def image_history(
    image_id: str,
    current_user: User = Depends(get_current_user),
    client=Depends(get_docker_client),
):
    try:
        return client.api.history(image_id)
    except Exception as e:
        raise handle_docker_error(e)


@router.get("/{image_id}/save")
async def save_image(
    image_id: str,
    current_user: User = Depends(require_operator),
    client=Depends(get_docker_client),
):
    try:
        stream = client.api.get_image(image_id)
        def iter_chunks():
            for chunk in stream:
                yield chunk
        return StreamingResponse(
            iter_chunks(),
            media_type="application/x-tar",
            headers={"Content-Disposition": f"attachment; filename={image_id[:12]}.tar"},
        )
    except Exception as e:
        raise handle_docker_error(e)


@router.post("/{image_id}/tag")
async def tag_image(
    image_id: str,
    body: ImageTagRequest,
    current_user: User = Depends(require_operator),
    client=Depends(get_docker_client),
):
    try:
        client.api.tag(image_id, body.repo, tag=body.tag)
        return {"status": "tagged"}
    except Exception as e:
        raise handle_docker_error(e)


@router.post("/{image_id}/push")
async def push_image(
    image_id: str,
    body: ImagePushRequest,
    current_user: User = Depends(require_operator),
    client=Depends(get_docker_client),
):
    async def event_generator():
        loop = asyncio.get_event_loop()
        try:
            repo, tag = body.tag.rsplit(":", 1) if ":" in body.tag else (body.tag, "latest")
            def do_push():
                return list(client.api.push(repo, tag=tag, stream=True, decode=True, auth_config=body.auth))
            events = await loop.run_in_executor(None, do_push)
            for event in events:
                yield f"data: {json.dumps(event)}\n\n"
        except Exception as e:
            yield f"data: {json.dumps({'error': str(e)})}\n\n"

    return StreamingResponse(
        event_generator(),
        media_type="text/event-stream",
        headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"},
    )


@router.delete("/prune")
async def prune_images(
    request: Request,
    all: bool = Query(False),
    current_user: User = Depends(require_operator),
    client=Depends(get_docker_client),
):
    try:
        workspace_id = get_workspace_id(request)
        filters = {}
        if workspace_id:
            filters["label"] = [f"{WORKSPACE_LABEL}={workspace_id}"]
        elif not all:
            filters = {"dangling": True}
        result = client.api.prune_images(filters=filters)
        return {
            "images_deleted": result.get("ImagesDeleted") or [],
            "space_reclaimed": result.get("SpaceReclaimed", 0),
        }
    except Exception as e:
        raise handle_docker_error(e)


@router.delete("/{image_id}")
async def remove_image(
    image_id: str,
    force: bool = Query(False),
    noprune: bool = Query(False),
    current_user: User = Depends(require_operator),
    client=Depends(get_docker_client),
):
    try:
        result = client.api.remove_image(image_id, force=force, noprune=noprune)
        return {"status": "removed", "deleted": result}
    except docker.errors.APIError as e:
        msg = str(e)
        if "stopped container" in msg or "must be forced" in msg or "conflict" in msg.lower():
            raise HTTPException(status_code=409, detail=msg)
        raise handle_docker_error(e)
    except Exception as e:
        raise handle_docker_error(e)