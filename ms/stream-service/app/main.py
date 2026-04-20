from contextlib import asynccontextmanager
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.config import settings
from app.ws import stats as ws_stats, logs as ws_logs, terminal as ws_terminal
from app.ws import events as ws_events, build as ws_build
from app.cache.client import redis_client


@asynccontextmanager
async def lifespan(app: FastAPI):
    await redis_client.connect()
    yield
    await redis_client.disconnect()


app = FastAPI(title="DockerVision Stream Service", version="1.0.0", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(ws_stats.router,    tags=["websockets"])
app.include_router(ws_logs.router,     tags=["websockets"])
app.include_router(ws_terminal.router, tags=["websockets"])
app.include_router(ws_events.router,   tags=["websockets"])
app.include_router(ws_build.router,    tags=["websockets"])


@app.get("/health")
async def health():
    return {"status": "ok", "service": "stream"}
