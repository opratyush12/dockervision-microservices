from pydantic import BaseModel
from typing import Optional, Dict, List, Any
from datetime import datetime


class VolumeSummary(BaseModel):
    name: str
    driver: str = "local"
    mountpoint: str = ""
    created_at: Optional[datetime] = None
    labels: Dict[str, str] = {}
    options: Dict[str, str] = {}
    scope: str = "local"


class VolumeCreateRequest(BaseModel):
    name: str
    driver: str = "local"
    driver_opts: Optional[Dict[str, str]] = None
    labels: Optional[Dict[str, str]] = None


class NetworkSummary(BaseModel):
    id: str
    name: str
    driver: str = "bridge"
    scope: str = "local"
    internal: bool = False
    ipam: Optional[Dict[str, Any]] = None
    labels: Dict[str, str] = {}
    containers: Dict[str, Any] = {}
    created: Optional[datetime] = None


class NetworkCreateRequest(BaseModel):
    name: str
    driver: str = "bridge"
    ipam: Optional[Dict[str, Any]] = None
    enable_ipv6: bool = False
    internal: bool = False
    attachable: bool = True
    options: Optional[Dict[str, str]] = None
    labels: Optional[Dict[str, str]] = None


class NetworkConnectRequest(BaseModel):
    container: str
    endpoint_config: Optional[Dict[str, Any]] = None


class NetworkDisconnectRequest(BaseModel):
    container: str
    force: bool = False
