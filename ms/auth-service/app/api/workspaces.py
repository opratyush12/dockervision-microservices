import uuid, secrets
from datetime import datetime, timedelta
from fastapi import APIRouter, Depends, HTTPException, BackgroundTasks
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, and_
from pydantic import BaseModel
from typing import Optional

from app.dependencies import get_db, get_current_user
from app.models.user import User
from app.models.workspace import Workspace, WorkspaceMember, Invitation
from app.services.email import email_service

router = APIRouter()


class WorkspaceCreate(BaseModel):
    name: str
    description: Optional[str] = None
    docker_host: Optional[str] = "tcp://host.docker.internal:2375"


class WorkspaceUpdate(BaseModel):
    name: Optional[str] = None
    description: Optional[str] = None
    docker_host: Optional[str] = None


class InviteRequest(BaseModel):
    email: str
    role: str = "viewer"


def _make_slug(name: str) -> str:
    import re
    return re.sub(r'[^a-z0-9]+', '-', name.lower()).strip('-')[:40] or "workspace"


async def _require_workspace_role(db, workspace_id, user_id, min_role="viewer"):
    result = await db.execute(
        select(WorkspaceMember).where(
            and_(WorkspaceMember.workspace_id == workspace_id, WorkspaceMember.user_id == user_id)
        )
    )
    member = result.scalar_one_or_none()
    if not member:
        raise HTTPException(status_code=403, detail="Not a member of this workspace")
    role_order = {"viewer": 0, "operator": 1, "admin": 2}
    if role_order.get(member.role, 0) < role_order.get(min_role, 0):
        raise HTTPException(status_code=403, detail=f"Requires {min_role} role in this workspace")
    return member


@router.get("")
async def list_my_workspaces(db: AsyncSession = Depends(get_db), current_user: User = Depends(get_current_user)):
    result = await db.execute(
        select(WorkspaceMember, Workspace)
        .join(Workspace, Workspace.id == WorkspaceMember.workspace_id)
        .where(WorkspaceMember.user_id == current_user.id)
        .order_by(Workspace.created_at.desc())
    )
    rows = result.all()
    return [
        {
            "id": ws.id, "name": ws.name, "slug": ws.slug,
            "description": ws.description, "docker_host": ws.docker_host,
            "role": member.role, "is_owner": ws.owner_id == current_user.id,
            "created_at": ws.created_at,
        }
        for member, ws in rows
    ]


@router.post("")
async def create_workspace(body: WorkspaceCreate, db: AsyncSession = Depends(get_db), current_user: User = Depends(get_current_user)):
    base_slug = _make_slug(body.name)
    slug = base_slug
    count = 0
    while True:
        existing = await db.execute(select(Workspace).where(Workspace.slug == slug))
        if not existing.scalar_one_or_none():
            break
        count += 1
        slug = f"{base_slug}-{count}"

    ws = Workspace(
        id=str(uuid.uuid4()), name=body.name, slug=slug,
        description=body.description, owner_id=current_user.id,
        docker_host=body.docker_host or "tcp://host.docker.internal:2375",
        created_at=datetime.utcnow(),
    )
    db.add(ws)
    await db.flush()

    member = WorkspaceMember(
        id=str(uuid.uuid4()), workspace_id=ws.id,
        user_id=current_user.id, role="admin", joined_at=datetime.utcnow(),
    )
    db.add(member)
    await db.commit()
    return {"id": ws.id, "name": ws.name, "slug": ws.slug, "role": "admin"}


@router.patch("/{workspace_id}")
async def update_workspace(
    workspace_id: str, body: WorkspaceUpdate,
    db: AsyncSession = Depends(get_db), current_user: User = Depends(get_current_user),
):
    await _require_workspace_role(db, workspace_id, current_user.id, "admin")
    ws = await db.get(Workspace, workspace_id)
    if not ws:
        raise HTTPException(status_code=404, detail="Workspace not found")
    if body.name: ws.name = body.name
    if body.description is not None: ws.description = body.description
    if body.docker_host: ws.docker_host = body.docker_host
    db.add(ws)
    await db.commit()
    return {"status": "updated"}


@router.get("/{workspace_id}/members")
async def list_members(workspace_id: str, db: AsyncSession = Depends(get_db), current_user: User = Depends(get_current_user)):
    await _require_workspace_role(db, workspace_id, current_user.id, "viewer")
    result = await db.execute(
        select(WorkspaceMember, User)
        .join(User, User.id == WorkspaceMember.user_id)
        .where(WorkspaceMember.workspace_id == workspace_id)
    )
    rows = result.all()
    return [
        {
            "id": member.id, "user_id": user.id,
            "username": user.username, "email": user.email,
            "role": member.role, "joined_at": member.joined_at,
            "is_active": user.is_active,
        }
        for member, user in rows
    ]


@router.patch("/{workspace_id}/members/{member_id}")
async def update_member_role(
    workspace_id: str, member_id: str, body: dict,
    db: AsyncSession = Depends(get_db), current_user: User = Depends(get_current_user),
):
    await _require_workspace_role(db, workspace_id, current_user.id, "admin")
    member = await db.get(WorkspaceMember, member_id)
    if not member or member.workspace_id != workspace_id:
        raise HTTPException(status_code=404, detail="Member not found")
    new_role = body.get("role")
    if new_role not in ("admin", "operator", "viewer"):
        raise HTTPException(status_code=400, detail="Invalid role")
    member.role = new_role
    db.add(member)
    await db.commit()
    return {"status": "updated", "role": new_role}


@router.delete("/{workspace_id}/members/{member_id}")
async def remove_member(
    workspace_id: str, member_id: str,
    db: AsyncSession = Depends(get_db), current_user: User = Depends(get_current_user),
):
    await _require_workspace_role(db, workspace_id, current_user.id, "admin")
    member = await db.get(WorkspaceMember, member_id)
    if not member or member.workspace_id != workspace_id:
        raise HTTPException(status_code=404, detail="Member not found")
    if member.user_id == current_user.id:
        raise HTTPException(status_code=400, detail="Cannot remove yourself")
    await db.delete(member)
    await db.commit()
    return {"status": "removed"}


@router.post("/{workspace_id}/invite")
async def invite_member(
    workspace_id: str,
    body: InviteRequest,
    background_tasks: BackgroundTasks,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    await _require_workspace_role(db, workspace_id, current_user.id, "admin")
    ws = await db.get(Workspace, workspace_id)
    if not ws:
        raise HTTPException(status_code=404, detail="Workspace not found")

    if body.role not in ("admin", "operator", "viewer"):
        raise HTTPException(status_code=400, detail="Invalid role")

    token = secrets.token_urlsafe(32)
    inv = Invitation(
        id=str(uuid.uuid4()),
        workspace_id=workspace_id,
        email=body.email,
        role=body.role,
        token=token,
        invited_by=current_user.id,
        created_at=datetime.utcnow(),
        expires_at=datetime.utcnow() + timedelta(days=7),
        accepted=False,
    )
    db.add(inv)
    await db.commit()

    # Send email in background
    background_tasks.add_task(
        email_service.send_invite,
        to_email=body.email,
        workspace_name=ws.name,
        invited_by=current_user.username,
        role=body.role,
        token=token,
    )

    return {
        "status": "invited",
        "email": body.email,
        "role": body.role,
        "token": token,
        "invite_link": f"/join/{token}",
        "expires_at": inv.expires_at,
        "email_sent": email_service.configured,
        "message": "Invitation created. " + (
            f"Email sent to {body.email}" if email_service.configured
            else f"Share this link manually: /join/{token}"
        ),
    }


@router.get("/invite/{token}")
async def get_invite_info(token: str, db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(Invitation).where(Invitation.token == token))
    inv = result.scalar_one_or_none()
    if not inv:
        raise HTTPException(status_code=404, detail="Invitation not found")
    if inv.accepted:
        raise HTTPException(status_code=400, detail="Invitation already accepted")
    if inv.expires_at and inv.expires_at < datetime.utcnow():
        raise HTTPException(status_code=400, detail="Invitation has expired")
    ws = await db.get(Workspace, inv.workspace_id)
    return {
        "workspace_name": ws.name if ws else "Unknown",
        "workspace_id": inv.workspace_id,
        "email": inv.email,
        "role": inv.role,
        "valid": True,
    }


@router.post("/invite/{token}/accept")
async def accept_invite(token: str, db: AsyncSession = Depends(get_db), current_user: User = Depends(get_current_user)):
    result = await db.execute(select(Invitation).where(Invitation.token == token))
    inv = result.scalar_one_or_none()
    if not inv or inv.accepted:
        raise HTTPException(status_code=400, detail="Invalid or already used invitation")
    if inv.expires_at and inv.expires_at < datetime.utcnow():
        raise HTTPException(status_code=400, detail="Invitation expired")

    existing = await db.execute(
        select(WorkspaceMember).where(
            and_(WorkspaceMember.workspace_id == inv.workspace_id, WorkspaceMember.user_id == current_user.id)
        )
    )
    if existing.scalar_one_or_none():
        raise HTTPException(status_code=409, detail="Already a member of this workspace")

    member = WorkspaceMember(
        id=str(uuid.uuid4()), workspace_id=inv.workspace_id,
        user_id=current_user.id, role=inv.role, joined_at=datetime.utcnow(),
    )
    db.add(member)
    inv.accepted = True
    db.add(inv)
    await db.commit()

    ws = await db.get(Workspace, inv.workspace_id)
    return {"status": "joined", "workspace_id": inv.workspace_id, "workspace_name": ws.name if ws else "", "role": inv.role}


@router.get("/{workspace_id}/invitations")
async def list_invitations(workspace_id: str, db: AsyncSession = Depends(get_db), current_user: User = Depends(get_current_user)):
    await _require_workspace_role(db, workspace_id, current_user.id, "admin")
    result = await db.execute(
        select(Invitation).where(Invitation.workspace_id == workspace_id).order_by(Invitation.created_at.desc())
    )
    invs = result.scalars().all()
    return [
        {
            "id": inv.id, "email": inv.email, "role": inv.role,
            "token": inv.token, "accepted": inv.accepted,
            "created_at": inv.created_at, "expires_at": inv.expires_at,
        }
        for inv in invs
    ]