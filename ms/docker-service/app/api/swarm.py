from fastapi import APIRouter, Depends
from app.dependencies import get_current_user, require_operator, require_admin, get_docker_client
from app.models.user import User
from app.docker.exceptions import handle_docker_error

router = APIRouter()

@router.post("/init")
async def init_swarm(body: dict, current_user: User = Depends(require_admin), client=Depends(get_docker_client)):
    try:
        result = client.api.init_swarm(
            advertise_addr=body.get("advertiseAddr"),
            listen_addr=body.get("listenAddr", "0.0.0.0:2377"),
        )
        return {"node_id": result}
    except Exception as e:
        raise handle_docker_error(e)

@router.post("/join")
async def join_swarm(body: dict, current_user: User = Depends(require_admin), client=Depends(get_docker_client)):
    try:
        client.api.join_swarm(remote_addrs=body.get("remoteAddrs", []), join_token=body.get("joinToken"))
        return {"status": "joined"}
    except Exception as e:
        raise handle_docker_error(e)

@router.post("/leave")
async def leave_swarm(body: dict, current_user: User = Depends(require_admin), client=Depends(get_docker_client)):
    try:
        client.api.leave_swarm(force=body.get("force", False))
        return {"status": "left"}
    except Exception as e:
        raise handle_docker_error(e)

@router.get("/services")
async def list_services(current_user: User = Depends(get_current_user), client=Depends(get_docker_client)):
    try:
        return client.api.services()
    except Exception as e:
        return []

@router.get("/nodes")
async def list_nodes(current_user: User = Depends(get_current_user), client=Depends(get_docker_client)):
    try:
        return client.api.nodes()
    except Exception as e:
        return []

@router.get("/secrets")
async def list_secrets(current_user: User = Depends(get_current_user), client=Depends(get_docker_client)):
    try:
        return client.api.secrets()
    except Exception as e:
        return []

@router.post("/secrets")
async def create_secret(body: dict, current_user: User = Depends(require_operator), client=Depends(get_docker_client)):
    try:
        import base64
        data = base64.b64decode(body.get("data", ""))
        result = client.api.create_secret(name=body["name"], data=data, labels=body.get("labels", {}))
        return result
    except Exception as e:
        raise handle_docker_error(e)
