# DockerVision — Microservices

Same functionality as the monolith, split into 3 independent backend services.

## Structure

```
dockervision/
├── auth-service/        → Login, register, workspaces, users, invitations, audit
├── docker-service/      → Containers, images, volumes, networks, compose, system
├── stream-service/      → WebSocket: stats, logs, terminal, events, build
├── frontend/            → React + Vite (unchanged)
├── nginx/               → API gateway — routes to the right service
└── docker-compose.yml   → Starts everything
```

## URL routing (all through port 8080)

| Path | Service | Port |
|---|---|---|
| `/auth/*` | auth-service | 8001 |
| `/api/users*` | auth-service | 8001 |
| `/api/workspaces*` | auth-service | 8001 |
| `/api/audit*` | auth-service | 8001 |
| `/api/containers*` | docker-service | 8002 |
| `/api/images*` | docker-service | 8002 |
| `/api/volumes*` | docker-service | 8002 |
| `/api/networks*` | docker-service | 8002 |
| `/api/compose*` | docker-service | 8002 |
| `/api/system*` | docker-service | 8002 |
| `/ws/*` | stream-service | 8003 |
| `/` | frontend | internal |

## Running

```bash
# First time — start everything
docker compose up -d

# Run migrations (auth-service owns the DB schema)
docker compose exec auth-service python -c "
import asyncio
from app.database import engine, Base
from app.models import user, workspace, audit, alert, host
async def m():
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
asyncio.run(m())
"

# Seed admin user
docker compose exec auth-service python -c "
import asyncio, uuid, datetime
from app.database import AsyncSessionLocal
from app.models.user import User
from app.models.workspace import Workspace, WorkspaceMember
from app.services.auth import hash_password
from sqlalchemy import select

async def seed():
    async with AsyncSessionLocal() as db:
        if (await db.execute(select(User))).scalars().first():
            print('Already seeded'); return
        u = User(id=str(uuid.uuid4()), username='admin', email='admin@localhost',
            hashed_password=hash_password('admin'), is_platform_admin=True,
            is_active=True, created_at=datetime.datetime.utcnow())
        db.add(u)
        await db.flush()
        ws = Workspace(id=str(uuid.uuid4()), name='Default', slug='default',
            owner_id=u.id, created_at=datetime.datetime.utcnow())
        db.add(ws)
        await db.flush()
        db.add(WorkspaceMember(id=str(uuid.uuid4()), workspace_id=ws.id,
            user_id=u.id, role='admin', joined_at=datetime.datetime.utcnow()))
        await db.commit()
        print('Done: admin / admin')

asyncio.run(seed())
"
```

Open http://localhost:8080

## Health checks

```bash
curl http://localhost:8080/health/auth    # auth-service
curl http://localhost:8080/health/docker  # docker-service
curl http://localhost:8080/health/stream  # stream-service
```

## Developing a single service

You can restart just one service without touching the others:

```bash
docker compose restart auth-service
docker compose restart docker-service
docker compose restart stream-service
```

Or rebuild just one after code changes:

```bash
docker compose up -d --build auth-service
```

## Service responsibilities

### auth-service
- User registration and login
- JWT token issuance and refresh
- Workspace CRUD and membership
- Email invitations
- Audit log
- Owns the database schema (runs migrations)

### docker-service
- All Docker daemon operations (read + write)
- Container lifecycle (create, start, stop, remove)
- Image management (pull, delete, inspect)
- Volumes, networks, compose, system info
- Workspace container isolation via Docker labels

### stream-service
- WebSocket real-time connections only
- Live stats streaming
- Log tail streaming
- Interactive terminal (exec)
- Docker event streaming
- Image build streaming

### frontend
- React 18 + Vite dev server
- Unchanged from the monolith
