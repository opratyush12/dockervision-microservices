# registry.py
from fastapi import APIRouter, Depends
from app.dependencies import require_operator, get_docker_client
from app.docker.exceptions import handle_docker_error

router = APIRouter()

@router.post("/login")
async def registry_login(body: dict, client=Depends(get_docker_client)):
    try:
        result = client.api.login(
            username=body.get("username"),
            password=body.get("password"),
            registry=body.get("serveraddress"),
        )
        return {"status": result.get("Status", "ok")}
    except Exception as e:
        raise handle_docker_error(e)

@router.post("/logout")
async def registry_logout(body: dict, client=Depends(get_docker_client)):
    return {"status": "logged out"}
