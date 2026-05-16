# PhoneBooth — Deployment & Local Start

This repo contains a React frontend and a Python (FastAPI) backend.

What this change adds
- A GitHub Actions workflow to deploy the frontend to GitHub Pages on pushes to `main` (see `.github/workflows/deploy-frontend.yml`).
- A GitHub Actions workflow to build and publish a backend Docker image to GitHub Container Registry (see `.github/workflows/build-backend-image.yml`).
- A `Dockerfile` for the backend in `app/backend`.
- A `start_all.ps1` helper to launch backend and frontend together locally (Windows PowerShell).
- Updated backend `requirements.txt` pins for reproducible builds.

Important notes
- GitHub Pages is static-only; the backend cannot run on GitHub Pages. The frontend can be hosted on GitHub Pages, and the backend can be deployed as a container to Render, Railway, Fly, or other container hosts.
- The backend image is published to GitHub Container Registry (`ghcr.io/<owner>/phonebooth-backend:latest`) by the workflow. You can deploy that image to any container host.

Local usage
- Start both frontend and backend together (Windows PowerShell):

```powershell
# from repo root
.\start_all.ps1
```

- Or start manually:

```powershell
# Activate venv and start backend
.\.venv\Scripts\Activate.ps1
python -m uvicorn server:app --reload --host 0.0.0.0 --port 8000

# Start frontend
cd app/frontend
npm start
```

Local LAN hosting (no external hosting)
--------------------------------------

You can run the backend locally and have another person on the same local network connect directly to your machine — no cloud hosting required.

1. Build the frontend (optional; the backend will serve the `build/` folder if present):

```powershell
cd app/frontend
npm ci --legacy-peer-deps
npm run build
```

2. Start the backend (it will serve the built frontend and provide the WebSocket endpoints):

```powershell
cd app/backend
.\.venv\Scripts\Activate.ps1
python server.py
# or: python -m uvicorn server:app --host 0.0.0.0 --port 8000
```

3. Share the host IP printed by the server (or run `ipconfig`) and have the other user open:

```
http://<HOST_IP>:8000/
```

Notes:
- Ensure your OS firewall allows inbound connections to the chosen port (default `8000`).
- This approach works when both users are on the same LAN. For Internet-wide connections you'd still need port forwarding or a public relay.

Deploying frontend to GitHub Pages
- Push your branch (typically `main`) and the workflow will run automatically to build `app/frontend` and publish to GitHub Pages.

Publishing the backend image
- After pushing `main`, the backend workflow will build and push an image to `ghcr.io`. You can then configure your hosting provider (Render, Railway, Fly, etc.) to deploy that image.

Optional: automatic backend deploy to Render
- You can add an additional workflow to call Render's API (or use Render's GitHub integration) to create/update a service. That requires `RENDER_SERVICE_ID` and `RENDER_API_KEY` repository secrets.

Automatic deploy flow (what I added)
- The backend workflow builds and pushes a Docker image to `ghcr.io`.
- If you set the repository secrets `RENDER_API_KEY` and `RENDER_SERVICE_ID`, the backend workflow will call the Render API to trigger a deploy and attempt to discover the service's domain.
- If the Render deploy succeeds and a domain is discovered, the backend workflow will trigger the frontend deploy workflow and pass the backend URL as an input. The frontend workflow will bake that URL into `app/frontend/public/env.js` so the site points at the live backend.

Repository secrets you should set (instructions -> Settings → Secrets → Actions)
- `RENDER_API_KEY` — API key for Render (if you use Render). Optional if you don't use Render.
- `RENDER_SERVICE_ID` — Your Render service id to trigger deploys. Optional.
- `BACKEND_URL` — (optional) If you prefer to manage the backend externally, set this to the public backend URL and the frontend deploy workflow will embed it into the static site.

Fly deployment (recommended free option)
- Fly.io offers a free tier suitable for small apps and supports deploying Docker images. If you want an automated, free backend deploy that works well with the GitHub image build I added, set these repository secrets:
	- `FLY_API_TOKEN` — your Fly personal access token
	- `FLY_APP_NAME` — the Fly app name (used to compute the public domain `https://<FLY_APP_NAME>.fly.dev`)

How it works with Fly
- The backend workflow will push the Docker image to GHCR. If `FLY_API_TOKEN` and `FLY_APP_NAME` are set, the workflow will call `flyctl deploy --image ... --app <FLY_APP_NAME>` and then the frontend workflow will be dispatched with `https://<FLY_APP_NAME>.fly.dev` as the backend URL to bake into the static site.

If you prefer a different provider, tell me and I will add provider-specific steps. For Fly I can also add a small helper script to create an app using the Fly API if you want me to (requires the token).

If you'd like, I can:
- Add a workflow that deploys directly to Railway, Fly, or Render's GitHub integration (requires provider-specific secrets).
- Create an automated Render service creation script, but that requires an account token and some configuration (region, instance plan).
