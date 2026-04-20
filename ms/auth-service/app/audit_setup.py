"""
Run this script ONCE to create the audit_logs table.
Run inside the auth-service container:

  docker compose exec auth-service python /app/audit_setup.py
"""
import asyncio
from app.database import engine, Base


async def create_audit_table():
    from app.models.audit import AuditLog  # import so Base sees it
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
    print("audit_logs table created (or already exists)")


asyncio.run(create_audit_table())