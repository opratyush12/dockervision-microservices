from pydantic import BaseModel
from typing import Optional, Dict, List, Any
from datetime import datetime


class ImageSummary(BaseModel):
    id: str
    short_id: str
    tags: List[str] = []
    created: datetime
    size: int
    virtual_size: int
    labels: Dict[str, str] = {}
    parent_id: str = ""


class ImageDetail(ImageSummary):
    architecture: str = ""
    os: str = ""
    author: str = ""
    config: Optional[Dict[str, Any]] = None
    root_fs: Optional[Dict[str, Any]] = None


class ImagePullRequest(BaseModel):
    image: str
    tag: str = "latest"
    platform: str = ""


class ImageBuildRequest(BaseModel):
    tag: str
    buildargs: Optional[Dict[str, str]] = None
    target: str = ""
    nocache: bool = False
    platform: str = ""
    rm: bool = True


class ImageTagRequest(BaseModel):
    repo: str
    tag: str = "latest"


class ImagePushRequest(BaseModel):
    tag: str
    auth: Optional[Dict[str, str]] = None


class ImageHistoryEntry(BaseModel):
    id: str
    created: datetime
    created_by: str
    size: int
    comment: str = ""
    tags: List[str] = []
