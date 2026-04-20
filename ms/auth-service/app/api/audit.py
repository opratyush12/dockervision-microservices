"""
Add this router to auth-service/app/api/audit.py
Then register it in auth-service/app/main.py:
  from app.api.audit import router as audit_router
  app.include_router(audit_router, tags=["audit"])
"""
from fastapi import APIRouter, Depends, Query
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select

from app.dependencies import get_db, get_current_user
from app.models.user import User
from app.models.audit import AuditLog

router = APIRouter()


@router.get("/api/audit")
async def get_audit_log(
    offset: int = Query(0),
    limit: int = Query(50, le=200),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    result = await db.execute(
        select(AuditLog)
        .order_by(AuditLog.created_at.desc())
        .offset(offset)
        .limit(limit)
    )
    logs = result.scalars().all()
    return [
        {
            "id": log.id,
            "action": log.action,
            "user_id": log.user_id,
            "target_id": log.target_id,
            "target_name": log.target_name,
            "result": log.result,
            "created_at": log.created_at.isoformat() if log.created_at else None,
        }
        for log in logs
    ]


@router.post("/api/audit/write")
async def write_audit_entry(
    body: dict,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Internal endpoint — called by other services to log actions."""
    from datetime import datetime
    import uuid
    entry = AuditLog(
        id=str(uuid.uuid4()),
        user_id=body.get("user_id") or current_user.id,
        action=body.get("action", "unknown"),
        target_id=body.get("target_id"),
        target_name=body.get("target_name"),
        payload=body.get("payload"),
        ip_address=body.get("ip_address"),
        result=body.get("result", "success"),
        error_message=body.get("error_message"),
        created_at=datetime.utcnow(),
    )
    db.add(entry)
    await db.commit()
    return {"status": "logged"}