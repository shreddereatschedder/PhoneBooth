PhoneBooth Desktop — Windows packaging notes

This folder contains a minimal Electron wrapper that starts the Python backend and opens the web UI.

Quick dev run

1. Ensure you have Node.js and Python installed.
2. From this folder run:

```powershell
npm ci
npm start
```

The app will attempt to run `server.py` from `../backend/server.py` using the first available Python (`py`, `python`, `python3`).

Packaging a distributable (recommended flow)

1. Build a standalone `server.exe` using PyInstaller (Windows):

```powershell
# from repo root
cd app/desktop
..\build_server_exe.ps1
# result: app/backend/dist/server.exe
```

2. Copy or move the built `server.exe` into `app/backend/` (the Electron build will include the `app/backend` folder as resources).

3. Build the electron installer (Windows) using `electron-builder`:

```powershell
# from app/desktop
npm ci
npm run dist
```

Notes & limitations
- PyInstaller may require additional hooks to correctly package `uvicorn`, `fastapi`, and dependencies; treat the generated `server.exe` as a prototype.
- The packaged installer will include the backend folder as `resources/server/...`. The Electron app will prefer a packaged `server.exe` if present, otherwise it will try to run system Python.
- Test on a Windows machine and ensure firewall rules allow inbound connections if you intend to accept LAN peers.
