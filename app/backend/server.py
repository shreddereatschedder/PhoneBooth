from fastapi import FastAPI, APIRouter, WebSocket, WebSocketDisconnect, HTTPException
from fastapi.responses import PlainTextResponse
from dotenv import load_dotenv
from starlette.middleware.cors import CORSMiddleware
from starlette.staticfiles import StaticFiles
from motor.motor_asyncio import AsyncIOMotorClient
import os
import logging
import random
import json
from pathlib import Path
from pydantic import BaseModel, ConfigDict
import uuid
from datetime import datetime, timezone, timedelta
import socket

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

# Optional MongoDB setup: if `MONGO_URL` is not provided we fall back to an in-memory
# store so the server can run as a local LAN host without requiring a remote DB.
mongo_url = os.environ.get('MONGO_URL')
if mongo_url:
    client = AsyncIOMotorClient(mongo_url)
    db = client[os.environ.get('DB_NAME', 'phonebooth')]
else:
    client = None
    db = None

app = FastAPI()
api_router = APIRouter(prefix='/api')

# ---- Room code generator (e.g. ROSE-7842) ----
ROOM_WORDS = [
    "ROSE", "MOON", "STAR", "LOVE", "GLOW", "DUSK", "DAWN", "MILK",
    "PEAR", "PLUM", "RUBY", "JADE", "MINT", "SAGE", "LILY", "IRIS",
    "WAVE", "SNOW", "FERN", "POND", "BIRD", "BEES", "BELL", "PINK",
]

def generate_room_code() -> str:
    word = random.choice(ROOM_WORDS)
    num = random.randint(1000, 9999)
    return f"{word}-{num}"

# ---- Models ----
class RoomCreate(BaseModel):
    pass

class RoomOut(BaseModel):
    model_config = ConfigDict(extra="ignore")
    code: str
    created_at: str

# ---- REST endpoints ----
@api_router.get("/")
async def root():
    return {"message": "PhoneBooth API", "status": "ok"}

@api_router.post("/rooms", response_model=RoomOut)
async def create_room():
    # try a few codes in case of collision (very unlikely)
    for _ in range(10):
        code = generate_room_code()
        if db is not None:
            existing = await db.rooms.find_one({"code": code})
        else:
            existing = code in rooms_inmemory
        if not existing:
            break
    else:
        raise HTTPException(500, "Could not generate room code")

    now = datetime.now(timezone.utc).isoformat()
    doc = {"code": code, "created_at": now, "host_connected": False, "guest_connected": False}
    if db is not None:
        await db.rooms.insert_one(doc)
    else:
        rooms_inmemory[code] = doc
    return RoomOut(code=code, created_at=now)

@api_router.get("/rooms/{code}")
async def get_room(code: str):
    code = code.upper()
    # check in-memory store first
    if code in rooms_inmemory:
        return rooms_inmemory[code]
    if db is not None:
        room = await db.rooms.find_one({"code": code}, {"_id": 0})
        if room:
            return room
    raise HTTPException(404, "Room not found")

# ---- WebSocket signaling ----
class RoomHub:
    def __init__(self):
        # code -> { 'host': ws | None, 'guest': ws | None }
        self.rooms: dict[str, dict[str, WebSocket | None]] = {}

    def get(self, code: str):
        return self.rooms.setdefault(code, {"host": None, "guest": None})

    async def join(self, code: str, role: str, ws: WebSocket):
        room = self.get(code)
        # If role taken, treat as guest unless it's empty
        if role not in ("host", "guest"):
            role = "guest"
        if room[role] is not None:
            # If host slot taken and a host reconnects, replace
            try:
                await room[role].close()
            except Exception:
                pass
        room[role] = ws
        return role

    def leave(self, code: str, role: str, ws: WebSocket):
        room = self.rooms.get(code)
        if not room:
            return
        if room.get(role) is ws:
            room[role] = None
        if not room["host"] and not room["guest"]:
            self.rooms.pop(code, None)

    async def relay(self, code: str, from_role: str, message: dict):
        room = self.rooms.get(code)
        if not room:
            return
        target_role = "guest" if from_role == "host" else "host"
        target = room.get(target_role)
        if target is not None:
            try:
                await target.send_text(json.dumps(message))
            except Exception:
                pass

    async def notify_peer_status(self, code: str):
        room = self.rooms.get(code)
        if not room:
            return
        host_connected = room["host"] is not None
        guest_connected = room["guest"] is not None
        msg_host = {"type": "peer_status", "peer_connected": guest_connected}
        msg_guest = {"type": "peer_status", "peer_connected": host_connected}
        if room["host"]:
            try:
                await room["host"].send_text(json.dumps(msg_host))
            except Exception:
                pass
        if room["guest"]:
            try:
                await room["guest"].send_text(json.dumps(msg_guest))
            except Exception:
                pass

hub = RoomHub()

# Simple in-memory rooms and WS connections for tests/mvp
rooms_inmemory = {}
ws_connections = {}

@app.get('/api/health')
async def health_check():
    return {"status": "healthy"}


@app.post('/api/room/create')
async def create_room_simple():
    room_code = str(uuid.uuid4())[:8].upper()
    rooms_inmemory[room_code] = {"code": room_code, "participants": 0}
    return {"code": room_code}


@app.post('/api/room/check')
async def check_room_simple(code: str):
    # check in-memory first, then fallback to DB
    if code in rooms_inmemory:
        return {"exists": True, "code": code}
    if db is not None:
        try:
            room = await db.rooms.find_one({"code": code}, {"_id": 0})
            if room:
                return {"exists": True, "code": code}
        except Exception:
            pass
    raise HTTPException(status_code=404, detail="Room not found")


@app.websocket('/ws/{room_code}/{client_id}')
async def ws_relay(websocket: WebSocket, room_code: str, client_id: str):
    await websocket.accept()
    if room_code not in ws_connections:
        ws_connections[room_code] = []
    ws_connections[room_code].append(websocket)
    try:
        while True:
            data = await websocket.receive_text()
            try:
                message = json.loads(data)
            except Exception:
                message = data
            for conn in list(ws_connections.get(room_code, [])):
                if conn is not websocket:
                    try:
                        await conn.send_text(json.dumps({"from": client_id, "payload": message}))
                    except Exception:
                        pass
    except WebSocketDisconnect:
        pass
    finally:
        if websocket in ws_connections.get(room_code, []):
            ws_connections[room_code].remove(websocket)

@app.websocket("/api/ws/{code}")
async def ws_endpoint(websocket: WebSocket, code: str, role: str = "guest"):
    await websocket.accept()
    code = code.upper()
    # ensure room exists (auto-create if missing for resilience)
    if db is not None:
        room_doc = await db.rooms.find_one({"code": code})
        if not room_doc:
            now = datetime.now(timezone.utc).isoformat()
            await db.rooms.insert_one({"code": code, "created_at": now, "host_connected": False, "guest_connected": False})
    else:
        if code not in rooms_inmemory:
            rooms_inmemory[code] = {"code": code, "created_at": datetime.now(timezone.utc).isoformat(), "host_connected": False, "guest_connected": False}

    assigned_role = await hub.join(code, role, websocket)
    await websocket.send_text(json.dumps({"type": "joined", "role": assigned_role, "code": code}))
    await hub.notify_peer_status(code)

    try:
        while True:
            raw = await websocket.receive_text()
            try:
                msg = json.loads(raw)
            except Exception:
                continue
            mtype = msg.get("type")
            # Relay signaling + state messages to peer
            if mtype in ("offer", "answer", "ice", "scene", "overlay", "countdown", "capture", "flash", "chat"):
                await hub.relay(code, assigned_role, msg)
    except WebSocketDisconnect:
        pass
    except Exception as e:
        logging.exception(f"WS error in room {code}: {e}")
    finally:
        hub.leave(code, assigned_role, websocket)
        await hub.notify_peer_status(code)

app.include_router(api_router)

# Serve frontend build if present so a user can run the backend locally and have
# peers connect over the LAN by opening http://<host-ip>:<port>/ in their browser.
build_dir = ROOT_DIR.parent / 'frontend' / 'build'
if build_dir.exists():
    app.mount('/', StaticFiles(directory=str(build_dir), html=True), name='frontend')


# Provide a dynamic runtime env script so the SPA can pick up the proper backend
# origin when served from the host machine. If `public/env.js` exists in the
# build it will be served by StaticFiles and override this route.
@app.get('/env.js')
async def env_js():
    # The client will evaluate window.location.origin so we set BACKEND_URL to
    # that value on the browser side to ensure the UI connects back to the
    # same origin that served the app.
    return PlainTextResponse("window._env_ = { BACKEND_URL: window.location.origin };", media_type='application/javascript')

app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=os.environ.get('CORS_ORIGINS', '*').split(','),
    allow_methods=["*"],
    allow_headers=["*"],
)

logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s'
)
logger = logging.getLogger(__name__)

# Background cleanup: rooms older than 24h
@app.on_event("startup")
async def on_startup():
    try:
        if db is not None:
            cutoff = (datetime.now(timezone.utc) - timedelta(hours=24)).isoformat()
            await db.rooms.delete_many({"created_at": {"$lt": cutoff}})
    except Exception as e:
        logger.warning(f"Startup cleanup failed: {e}")

@app.on_event("shutdown")
async def shutdown_db_client():
    if client is not None:
        client.close()


# Helper to get the host machine's LAN IP for informational printing when run
def get_lan_ip() -> str:
    try:
        # connect to a public IP to force OS to reveal the outbound interface
        s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        s.connect(("8.8.8.8", 80))
        ip = s.getsockname()[0]
        s.close()
        return ip
    except Exception:
        return "127.0.0.1"


if __name__ == '__main__':
    # Allow launching the backend directly for local/LAN use. Defaults to
    # 0.0.0.0 so peers on the same network can reach it. Use `PORT` and
    # `HOST` env vars to override.
    import uvicorn
    host = os.environ.get('HOST', '0.0.0.0')
    port = int(os.environ.get('PORT', '8000'))
    print(f"Starting PhoneBooth backend on {host}:{port}")
    if host == '0.0.0.0':
        print(f"Accessible on LAN at http://{get_lan_ip()}:{port}/")
    uvicorn.run('server:app', host=host, port=port, reload=False)
