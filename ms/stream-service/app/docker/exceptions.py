from fastapi import HTTPException, status
import docker.errors


def handle_docker_error(e: Exception) -> HTTPException:
    """Map Docker SDK exceptions to HTTP errors."""
    if isinstance(e, docker.errors.NotFound):
        return HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(e))
    elif isinstance(e, docker.errors.APIError):
        msg = str(e)
        if "409" in msg or "Conflict" in msg:
            return HTTPException(status_code=status.HTTP_409_CONFLICT, detail=msg)
        elif "403" in msg or "Forbidden" in msg:
            return HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail=msg)
        return HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail=msg)
    elif isinstance(e, docker.errors.DockerException):
        return HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=f"Docker daemon error: {str(e)}",
        )
    return HTTPException(
        status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
        detail=str(e),
    )
