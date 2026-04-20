from contextlib import asynccontextmanager
from fastapi import FastAPI, Depends
from fastapi.middleware.cors import CORSMiddleware
from fastapi.middleware.gzip import GZipMiddleware
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from app.api.audit import router as audit_router
from app.config import settings
from app.api import auth, users, workspaces
from app.cache.client import redis_client
from app.dependencies import get_db, get_current_user
from app.models.audit import AuditLog
from app.models.user import User


@asynccontextmanager
async def lifespan(app: FastAPI):
    await redis_client.connect()
    yield
    await redis_client.disconnect()


app = FastAPI(title="DockerVision Auth Service", version="1.0.0", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)
app.add_middleware(GZipMiddleware, minimum_size=1000)

app.include_router(audit_router, tags=["audit"])
app.include_router(auth.router,       prefix="/auth",           tags=["auth"])
app.include_router(users.router,      prefix="/api/users",      tags=["users"])
app.include_router(workspaces.router, prefix="/api/workspaces", tags=["workspaces"])


@app.get("/health")
async def health():
    return {"status": "ok", "service": "auth"}


@app.get("/api/audit")
async def get_audit_log(
    offset: int = 0,
    limit: int = 50,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    result = await db.execute(
        select(AuditLog).order_by(AuditLog.created_at.desc()).offset(offset).limit(limit)
    )
    logs = result.scalars().all()
    return [
        {
            "id": l.id, "action": l.action, "user_id": l.user_id,
            "target_id": l.target_id, "target_name": l.target_name,
            "result": l.result,
            "created_at": l.created_at.isoformat() if l.created_at else None,
        }
        for l in logs
    ]
