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

Deploying frontend to GitHub Pages
- Push your branch (typically `main`) and the workflow will run automatically to build `app/frontend` and publish to GitHub Pages.

Publishing the backend image
- After pushing `main`, the backend workflow will build and push an image to `ghcr.io`. You can then configure your hosting provider (Render, Railway, Fly, etc.) to deploy that image.

Optional: automatic backend deploy to Render
- You can add an additional workflow to call Render's API (or use Render's GitHub integration) to create/update a service. That requires `RENDER_SERVICE_ID` and `RENDER_API_KEY` repository secrets.
