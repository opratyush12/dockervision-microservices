from datetime import datetime
from typing import Optional, Dict, Any
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.audit import AuditLog


async def write_audit(
    db: AsyncSession,
    action: str,
    user_id: Optional[str] = None,
    target_id: Optional[str] = None,
    target_name: Optional[str] = None,
    payload: Optional[Dict[str, Any]] = None,
    ip_address: Optional[str] = None,
    user_agent: Optional[str] = None,
    result: str = "success",
    error_message: Optional[str] = None,
) -> None:
    entry = AuditLog(
        user_id=user_id,
        action=action,
        target_id=target_id,
        target_name=target_name,
        payload=payload,
        ip_address=ip_address,
        user_agent=user_agent,
        result=result,
        error_message=error_message,
        created_at=datetime.utcnow(),
    )
    db.add(entry)
    await db.commit()
