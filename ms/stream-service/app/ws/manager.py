from fastapi import WebSocket
from typing import Dict, Set
import asyncio
import json


class ConnectionManager:
    def __init__(self):
        self.active: Dict[str, Set[WebSocket]] = {}

    async def connect(self, ws: WebSocket, room: str):
        await ws.accept()
        self.active.setdefault(room, set()).add(ws)

    def disconnect(self, ws: WebSocket, room: str):
        self.active.get(room, set()).discard(ws)
        if room in self.active and not self.active[room]:
            del self.active[room]

    def is_room_active(self, room: str) -> bool:
        return bool(self.active.get(room))

    async def send_json(self, ws: WebSocket, data: dict):
        try:
            await ws.send_json(data)
            return True
        except Exception:
            return False

    async def send_bytes(self, ws: WebSocket, data: bytes):
        try:
            await ws.send_bytes(data)
            return True
        except Exception:
            return False

    async def broadcast(self, room: str, data: dict):
        dead = set()
        for ws in list(self.active.get(room, set())):
            try:
                await ws.send_json(data)
            except Exception:
                dead.add(ws)
        for ws in dead:
            self.disconnect(ws, room)

    async def broadcast_bytes(self, room: str, data: bytes):
        dead = set()
        for ws in list(self.active.get(room, set())):
            try:
                await ws.send_bytes(data)
            except Exception:
                dead.add(ws)
        for ws in dead:
            self.disconnect(ws, room)


manager = ConnectionManager()
