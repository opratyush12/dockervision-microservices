from fastapi import APIRouter, Depends, Query
from app.dependencies import get_current_user, require_operator, require_admin, get_docker_client
from app.models.user import User
from app.docker.exceptions import handle_docker_error

router = APIRouter()


@router.get("/info")
async def system_info(current_user: User = Depends(get_current_user), client=Depends(get_docker_client)):
    try:
        return client.api.info()
    except Exception as e:
        raise handle_docker_error(e)


@router.get("/version")
async def system_version(current_user: User = Depends(get_current_user), client=Depends(get_docker_client)):
    try:
        return client.api.version()
    except Exception as e:
        raise handle_docker_error(e)


@router.get("/df")
async def disk_usage(
    verbose: bool = Query(False),
    current_user: User = Depends(get_current_user),
    client=Depends(get_docker_client),
):
    try:
        return client.api.df()
    except Exception as e:
        raise handle_docker_error(e)


@router.post("/prune")
async def system_prune(
    body: dict = {},
    current_user: User = Depends(require_admin),
    client=Depends(get_docker_client),
):
    try:
        results = {}
        if body.get("volumes"):
            results["volumes"] = client.api.prune_volumes()
        results["containers"] = client.api.prune_containers()
        results["images"] = client.api.prune_images(filters={"dangling": not body.get("all", False)})
        results["networks"] = client.api.prune_networks()
        return results
    except Exception as e:
        raise handle_docker_error(e)


@router.get("/ping")
async def ping(client=Depends(get_docker_client)):
    try:
        client.api.ping()
        return {"status": "ok", "api_version": client.api.api_version}
    except Exception as e:
        return {"status": "error", "detail": str(e)}
