# Civic Pulse

Unified civic reporting, intelligence, and municipal operations platform for the Bhubaneswar, Odisha pilot.

> **DEMO MODE NOTICE:** Authentication and DigiLocker KYC are intentionally mocked via persistent demo role switching (`demo_personas` + `demo_sessions`). Worker station coordinates and emergency dispatches are simulated demonstration data and do **not** connect to real police, ambulance, or fire-service systems.

## Environment Variables (`.env.example`)
| Variable | Default | Purpose |
| :--- | :--- | :--- |
| `APP_NAME` | `Civic Pulse` | FastAPI application title |
| `ENVIRONMENT` | `development` | Runtime environment label (`development` / `demo-production`) |
| `DATABASE_URL` | `sqlite:///./civic_pulse.db` | SQLAlchemy database URL (use `sqlite:////data/civic_pulse.db` in Docker) |
| `CORS_ORIGINS` | `http://localhost:5173,http://127.0.0.1:5173` | Comma-separated allowed CORS origins |
| `UPLOAD_DIR` | `uploads` | Persistent directory for uploaded evidence files |
| `VITE_API_BASE_URL` | `/api/v1` | Frontend API base URL (proxied by Vite in dev and Nginx in Docker) |

## Deployment (Docker Compose — Recommended)
```powershell
docker compose up --build -d
docker compose exec backend python scripts/seed_database.py
```
- Serves the React SPA on port `80` with `/api/`, `/uploads/`, and `/ws` proxied to FastAPI (`8000`).
- Persists SQLite in volume `civic_data` (`/data/civic_pulse.db`) and evidence uploads in `civic_uploads` (`/uploads`).
- Never auto-resets the database on startup; runs `alembic upgrade head` automatically.

## Local Development
```powershell
# 1. Backend (FastAPI + SQLite + Alembic)
cd backend
python -m alembic upgrade head
python scripts/seed_database.py
python -m uvicorn app.main:app --reload --port 8000

# 2. Frontend (React + Vite)
cd frontend
npm install
npm run dev
```

## Database Management
```powershell
# Idempotent seed (safe to re-run)
cd backend
python scripts/seed_database.py

# Explicit demo reset (never auto-run on startup)
python scripts/reset_demo_database.py
```

## Testing & Verification
```powershell
# Backend test suite (9 integration, security, geo, and WebSocket tests)
cd backend
python -m pytest -v

# Frontend typecheck & production build
cd frontend
npm run typecheck
npm run build
```
