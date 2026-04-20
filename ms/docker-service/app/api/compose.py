# compose.py
from fastapi import APIRouter, Depends
from app.dependencies import get_current_user, require_operator, get_docker_client
from app.models.user import User

router = APIRouter()

@router.get("")
async def list_projects(current_user: User = Depends(get_current_user), client=Depends(get_docker_client)):
    """List compose projects detected via container labels."""
    try:
        containers = client.containers.list(all=True)
        projects = {}
        for c in containers:
            labels = c.labels or {}
            project = labels.get("com.docker.compose.project")
            if project:
                if project not in projects:
                    projects[project] = {
                        "name": project,
                        "services": [],
                        "status": "running",
                        "config_files": labels.get("com.docker.compose.project.config_files", ""),
                    }
                projects[project]["services"].append({
                    "name": labels.get("com.docker.compose.service", ""),
                    "container_id": c.id[:12],
                    "state": c.status,
                })
        return list(projects.values())
    except Exception as e:
        return []
