from datetime import datetime, timedelta
from typing import Optional, Dict, Any
from jose import jwt, JWTError
from passlib.context import CryptContext
from app.config import settings
from app.cache.client import redis_client

pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")
REFRESH_TOKEN_PREFIX = "refresh_token:"


def hash_password(password: str) -> str:
    return pwd_context.hash(password)


def verify_password(plain: str, hashed: str) -> bool:
    return pwd_context.verify(plain, hashed)


def create_access_token(data: Dict[str, Any]) -> str:
    to_encode = data.copy()
    expire = datetime.utcnow() + timedelta(minutes=settings.ACCESS_TOKEN_EXPIRE_MINUTES)
    to_encode.update({"exp": expire, "type": "access"})
    return jwt.encode(to_encode, settings.JWT_SECRET, algorithm=settings.JWT_ALGORITHM)


def decode_access_token(token: str) -> Optional[Dict[str, Any]]:
    try:
        payload = jwt.decode(token, settings.JWT_SECRET, algorithms=[settings.JWT_ALGORITHM])
        if payload.get("type") != "access":
            return None
        return payload
    except JWTError:
        return None


async def store_refresh_token(user_id: str, token: str) -> None:
    await redis_client.set(
        f"{REFRESH_TOKEN_PREFIX}{token}",
        user_id,
        ex=settings.REFRESH_TOKEN_EXPIRE_DAYS * 86400
    )


async def verify_refresh_token(token: str) -> Optional[str]:
    return await redis_client.get(f"{REFRESH_TOKEN_PREFIX}{token}")


async def revoke_refresh_token(token: str) -> None:
    await redis_client.delete(f"{REFRESH_TOKEN_PREFIX}{token}")