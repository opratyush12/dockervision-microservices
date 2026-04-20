import os
import docker


def get_docker_client() -> docker.DockerClient:
    """
    Get Docker client using DOCKER_HOST env var.
    On Windows: tcp://host.docker.internal:2375
    On Linux:   unix:///var/run/docker.sock
    """
    host = os.environ.get("DOCKER_HOST", "unix:///var/run/docker.sock")
    try:
        return docker.DockerClient(base_url=host)
    except Exception as e:
        raise RuntimeError(f"Cannot connect to Docker at {host}: {e}")


def get_low_level_client() -> docker.APIClient:
    host = os.environ.get("DOCKER_HOST", "unix:///var/run/docker.sock")
    return docker.APIClient(base_url=host)
