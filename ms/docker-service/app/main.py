from contextlib import asynccontextmanager
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.middleware.gzip import GZipMiddleware

from app.config import settings
from app.api import containers, images, volumes, networks, compose, system, registry, swarm
from app.cache.client import redis_client


@asynccontextmanager
async def lifespan(app: FastAPI):
    await redis_client.connect()
    yield
    await redis_client.disconnect()


app = FastAPI(title="DockerVision Docker Service", version="1.0.0", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)
app.add_middleware(GZipMiddleware, minimum_size=1000)

app.include_router(containers.router, prefix="/api/containers", tags=["containers"])
app.include_router(images.router,     prefix="/api/images",     tags=["images"])
app.include_router(volumes.router,    prefix="/api/volumes",    tags=["volumes"])
app.include_router(networks.router,   prefix="/api/networks",   tags=["networks"])
app.include_router(compose.router,    prefix="/api/compose",    tags=["compose"])
app.include_router(system.router,     prefix="/api/system",     tags=["system"])
app.include_router(registry.router,   prefix="/api/registry",   tags=["registry"])
app.include_router(swarm.router,      prefix="/api/swarm",      tags=["swarm"])


@app.get("/health")
async def health():
    return {"status": "ok", "service": "docker"}
