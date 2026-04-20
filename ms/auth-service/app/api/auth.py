import uuid
from datetime import datetime
from fastapi import APIRouter, Depends, HTTPException, status, Response, Request
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from pydantic import BaseModel
from typing import Optional

from app.dependencies import get_db, get_current_user
from app.models.user import User
from app.models.workspace import Workspace, WorkspaceMember
from app.services.auth import (
    verify_password, hash_password,
    create_access_token, create_refresh_token,
    store_refresh_token, verify_refresh_token, revoke_refresh_token,
)
from app.config import settings

router = APIRouter()


class LoginRequest(BaseModel):
    username: str
    password: str


class RegisterRequest(BaseModel):
    username: str
    email: str
    password: str
    workspace_name: Optional[str] = None  # optional: create workspace on signup


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    expires_in: int


def _make_slug(name: str) -> str:
    import re
    slug = re.sub(r'[^a-z0-9]+', '-', name.lower()).strip('-')
    return slug[:40] or "workspace"


@router.post("/register")
async def register(body: RegisterRequest, db: AsyncSession = Depends(get_db)):
    """Anyone can register. Optionally creates a workspace and makes them admin of it."""
    # Validate
    if len(body.password) < 6:
        raise HTTPException(status_code=400, detail="Password must be at least 6 characters")
    if len(body.username) < 3:
        raise HTTPException(status_code=400, detail="Username must be at least 3 characters")

    existing = await db.execute(select(User).where(User.username == body.username))
    if existing.scalar_one_or_none():
        raise HTTPException(status_code=409, detail=f"Username '{body.username}' is already taken")

    existing_email = await db.execute(select(User).where(User.email == body.email))
    if existing_email.scalar_one_or_none():
        raise HTTPException(status_code=409, detail="Email already registered")

    user = User(
        id=str(uuid.uuid4()),
        username=body.username,
        email=body.email,
        hashed_password=hash_password(body.password),
        is_active=True,
        is_platform_admin=False,
        created_at=datetime.utcnow(),
    )
    db.add(user)
    await db.flush()  # get user.id

    # Auto-create a workspace if name provided, or use username
    ws_name = body.workspace_name or f"{body.username}'s workspace"
    base_slug = _make_slug(ws_name)

    # Ensure slug is unique
    slug = base_slug
    count = 0
    while True:
        existing_ws = await db.execute(select(Workspace).where(Workspace.slug == slug))
        if not existing_ws.scalar_one_or_none():
            break
        count += 1
        slug = f"{base_slug}-{count}"

    workspace = Workspace(
        id=str(uuid.uuid4()),
        name=ws_name,
        slug=slug,
        owner_id=user.id,
        created_at=datetime.utcnow(),
    )
    db.add(workspace)
    await db.flush()

    # Make user admin of their own workspace
    member = WorkspaceMember(
        id=str(uuid.uuid4()),
        workspace_id=workspace.id,
        user_id=user.id,
        role="admin",
        joined_at=datetime.utcnow(),
    )
    db.add(member)
    await db.commit()

    return {
        "status": "registered",
        "user_id": user.id,
        "workspace_id": workspace.id,
        "workspace_slug": workspace.slug,
        "message": f"Account created. Your workspace '{ws_name}' is ready."
    }


@router.post("/login", response_model=TokenResponse)
async def login(
    request: Request,
    body: LoginRequest,
    response: Response,
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(select(User).where(User.username == body.username))
    user = result.scalar_one_or_none()

    if not user or not verify_password(body.password, user.hashed_password):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid username or password")
    if not user.is_active:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Account disabled")

    user.last_login = datetime.utcnow()
    await db.commit()

    # Get user's workspaces to embed in token
    ws_result = await db.execute(
        select(WorkspaceMember).where(WorkspaceMember.user_id == user.id)
    )
    memberships = ws_result.scalars().all()

    access_token = create_access_token({
        "sub": user.id,
        "username": user.username,
        "is_platform_admin": user.is_platform_admin,
        "workspace_ids": [m.workspace_id for m in memberships],
    })
    refresh_token = create_refresh_token(user.id)
    await store_refresh_token(user.id, refresh_token)

    response.set_cookie(
        key="refresh_token", value=refresh_token,
        httponly=True, samesite="strict",
        secure=settings.ENV != "development",
        max_age=settings.REFRESH_TOKEN_EXPIRE_DAYS * 86400,
    )

    return TokenResponse(access_token=access_token, expires_in=settings.ACCESS_TOKEN_EXPIRE_MINUTES * 60)


@router.post("/refresh", response_model=TokenResponse)
async def refresh_token(request: Request, response: Response, db: AsyncSession = Depends(get_db)):
    token = request.cookies.get("refresh_token")
    if not token:
        raise HTTPException(status_code=401, detail="No refresh token")

    user_id = await verify_refresh_token(token)
    if not user_id:
        raise HTTPException(status_code=401, detail="Invalid refresh token")

    user = await db.get(User, user_id)
    if not user or not user.is_active:
        raise HTTPException(status_code=401, detail="User not found")

    await revoke_refresh_token(token)

    ws_result = await db.execute(select(WorkspaceMember).where(WorkspaceMember.user_id == user.id))
    memberships = ws_result.scalars().all()

    new_access = create_access_token({
        "sub": user.id,
        "username": user.username,
        "is_platform_admin": user.is_platform_admin,
        "workspace_ids": [m.workspace_id for m in memberships],
    })
    new_refresh = create_refresh_token(user.id)
    await store_refresh_token(user.id, new_refresh)

    response.set_cookie(
        key="refresh_token", value=new_refresh,
        httponly=True, samesite="strict",
        secure=settings.ENV != "development",
        max_age=settings.REFRESH_TOKEN_EXPIRE_DAYS * 86400,
    )
    return TokenResponse(access_token=new_access, expires_in=settings.ACCESS_TOKEN_EXPIRE_MINUTES * 60)


@router.post("/logout")
async def logout(request: Request, response: Response, current_user: User = Depends(get_current_user)):
    token = request.cookies.get("refresh_token")
    if token:
        await revoke_refresh_token(token)
    response.delete_cookie("refresh_token")
    return {"detail": "Logged out"}


@router.get("/me")
async def get_me(
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    ws_result = await db.execute(
        select(WorkspaceMember, Workspace)
        .join(Workspace, Workspace.id == WorkspaceMember.workspace_id)
        .where(WorkspaceMember.user_id == current_user.id)
    )
    rows = ws_result.all()
    workspaces = [
        {
            "id": ws.id,
            "name": ws.name,
            "slug": ws.slug,
            "role": member.role,
            "is_owner": ws.owner_id == current_user.id,
        }
        for member, ws in rows
    ]
    return {
        "id": current_user.id,
        "username": current_user.username,
        "email": current_user.email,
        "is_platform_admin": current_user.is_platform_admin,
        "is_active": current_user.is_active,
        "created_at": current_user.created_at,
        "last_login": current_user.last_login,
        "workspaces": workspaces,
        "role": "admin",  # backward compat
    }
