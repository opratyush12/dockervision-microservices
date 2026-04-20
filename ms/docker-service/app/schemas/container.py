from pydantic import BaseModel
from typing import Optional, Dict, List, Any
from datetime import datetime


class PortBinding(BaseModel):
    host_ip: str = ""
    host_port: str = ""
    container_port: str = ""
    protocol: str = "tcp"


class NetworkInfo(BaseModel):
    ip_address: str = ""
    gateway: str = ""
    mac_address: str = ""
    subnet: str = ""
    network_id: str = ""


class MountInfo(BaseModel):
    type: str = "bind"
    source: str = ""
    destination: str = ""
    mode: str = "rw"
    rw: bool = True


class RestartPolicy(BaseModel):
    name: str = "no"
    maximum_retry_count: int = 0


class ContainerSummary(BaseModel):
    id: str
    name: str
    image: str
    image_id: str
    status: str
    state: str
    created: datetime
    ports: List[PortBinding] = []
    networks: Dict[str, NetworkInfo] = {}
    labels: Dict[str, str] = {}
    compose_project: Optional[str] = None


class ContainerDetail(ContainerSummary):
    mounts: List[MountInfo] = []
    env: List[str] = []
    cmd: List[str] = []
    entrypoint: List[str] = []
    hostname: str = ""
    restart_policy: Optional[RestartPolicy] = None
    platform: str = ""
    working_dir: str = ""
    user: str = ""


class ContainerCreateRequest(BaseModel):
    image: str
    name: Optional[str] = None
    command: Optional[List[str]] = None
    entrypoint: Optional[List[str]] = None
    ports: List[PortBinding] = []
    volumes: List[MountInfo] = []
    env: List[str] = []
    networks: List[str] = []
    hostname: Optional[str] = None
    restart_policy: Optional[RestartPolicy] = None
    resources: Optional[Dict[str, Any]] = None
    labels: Dict[str, str] = {}
    detach: bool = True


class ContainerStats(BaseModel):
    id: str
    name: str
    ts: int
    cpu_pct: float
    mem_usage: int
    mem_limit: int
    mem_pct: float
    net_rx: int
    net_tx: int
    block_read: int
    block_write: int
    pids: int


class ExecCreateRequest(BaseModel):
    cmd: List[str] = ["/bin/bash"]
    tty: bool = True
    stdin: bool = True
    env: List[str] = []
    workdir: str = "/"


class ExecRunRequest(BaseModel):
    cmd: List[str]
    tty: bool = False


class BatchActionRequest(BaseModel):
    action: str
    ids: List[str]
    options: Optional[Dict[str, Any]] = None
