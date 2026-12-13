# CivicPulse — Bhubaneswar Municipal Operations & Civic Intelligence

**Cleaner Cities, Brighter Tomorrow.**

CivicPulse is a light-first, AI-assisted civic reporting, urban intelligence, and municipal operations platform built for the **Bhubaneswar, Odisha** pilot. It connects citizens, central operators, municipal department heads, and field crews in real time.

- **Live Deployment (GitHub Pages):** https://abhinavkumar36.github.io/CivicPulse/

> **DEMO MODE NOTICE:** Authentication and DigiLocker KYC are intentionally simulated via browser-scoped demo role switching (`demo_personas` + `demo_sessions`). Worker station coordinates and emergency dispatches are synthetic demonstration data and do **not** connect to real police, ambulance, or fire-service systems. Gemini AI outputs are advisory only and require human verification.

---

## Key Capabilities

### Four Role-Based Experiences
- **Citizen Portal (`/citizen`, `/citizen/report`, `/citizen/reports`, `/citizen/map`, `/citizen/community`, `/citizen/emergency`, `/citizen/profile`)**
  - Guided 5-step issue reporting with **Multimodal Input** (**Text**, **Voice** speech-to-text dictation, and **Image** photo capture/upload).
  - Optional **Gemini AI** natural-language extraction that drafts structured title, description, category, and urgency for citizen review.
  - Anonymous reporting option, community upvoting/support (1 per citizen per issue with withdrawal), real-time status tracking, and separate emergency reporting.
- **Central Operator Command (`/operator`, `/operator/issues`, `/operator/map`, `/operator/emergencies`)**
  - **Command Center (`/operator`)**: Citywide KPIs, live queue distribution chart, and quick operational shortcuts.
  - **Issue Management (`/operator/issues`)**: Search/filter queue, 7-factor explainable priority scoring, mandatory-reason priority overrides, duplicate candidate detection & linking, and department assignment.
  - **Live Civic & Hotspot Map (`/operator/map`)**: Interactive Leaflet map with OpenStreetMap tiles, **Locate Me** GPS centering, 67 Bhubaneswar ward boundaries, ward filtering, and geographic hotspot clustering.
  - **Emergency & SOS Desk (`/operator/emergencies`)**: Verify emergency reports, activate/end official SOS broadcasts independently from incident closure, and monitor department acknowledgements and responder dispatches.
- **Department Head Portal (`/department`)**
  - Departmental issue queue, worker allocation, emergency alert acknowledgements, and ranked responder dispatch.
- **Field Worker Portal (`/worker`)**
  - Mobile-first task execution: acknowledge assignments, start work, update progress, and upload completion evidence.

---

## Architecture & Tech Stack

### Frontend (GitHub Pages)
- **Framework:** React 18, TypeScript, Vite
- **Styling & UI:** Tailwind CSS, Lucide React, Plus Jakarta Sans / Inter / JetBrains Mono
- **Data & Routing:** TanStack Query, React Router, React Hook Form, Zod
- **Maps & Charts:** Leaflet / React-Leaflet (OpenStreetMap + 67 Bhubaneswar ward polygons + `Locate Me`), Recharts

### Backend (Supabase)
- **Database:** Supabase PostgreSQL with Row Level Security (RLS), transactional RPCs (`supabase/migrations/`), and 67 seeded Bhubaneswar wards + synthetic demo records.
- **Edge Functions (`supabase/functions/`):**
  - `demo-session` — Browser-scoped demo persona & role switching
  - `submit-issue` — Civic issue creation & community support toggling
  - `triage-issue` — Operator verification, priority override, duplicate linking, & department assignment
  - `assign-worker` — Department head worker allocation
  - `worker-progress` — Field crew status updates & completion evidence
  - `emergency-command` — Emergency reporting, verification, SOS activation/ending, & incident closure
  - `department-emergency` — Department acknowledgements & responder dispatch
  - `compute-hotspots` — Geographic clustering of unresolved issues
  - `gemini-intelligence` — Google Gemini API structured extraction & operational summaries
- **Storage & Realtime:** Private Supabase Storage buckets (`citizen-evidence`, `completion-evidence`, `emergency-evidence`) and Supabase Realtime subscriptions with polling fallback.

*(The original FastAPI + SQLite + Alembic implementation is preserved in `backend/` as a local rollback reference.)*

---

## Repository Structure

```text
CivicPulse/
├── frontend/                  # React + TypeScript + Vite SPA
│   ├── public/                # Static assets (favicon.png, civicpulse-logo.jpg)
│   └── src/
│       ├── app/               # Router, providers, role-aware AppShell
│       ├── components/        # UI primitives, CivicMap, DemoRoleBanner, CivicPulseLogo
│       ├── features/          # Landing, Citizen, Operator, Department, Worker pages
│       └── lib/               # Supabase client, storage, Realtime, Gemini client
├── supabase/
│   ├── config.toml            # Supabase project configuration
│   ├── migrations/            # PostgreSQL schema, RLS, RPCs, Bhubaneswar & ward seeds
│   └── functions/             # 9 Deno Edge Functions
├── backend/                   # Legacy FastAPI + SQLite + Alembic rollback reference
└── .github/workflows/         # GitHub Pages CI/CD deployment
```

---

## Environment Variables

### Frontend (`frontend/.env` / GitHub Actions)
| Variable | Purpose |
| :--- | :--- |
| `VITE_SUPABASE_URL` | Public Supabase project URL |
| `VITE_SUPABASE_ANON_KEY` | Public Supabase publishable/anon key (never put `service_role` in frontend) |

### Supabase Edge Function Secrets
Configure via Supabase Dashboard or `npx supabase secrets set`:
- `GEMINI_API_KEY` — Google Gemini API key
- `GEMINI_MODEL` — Gemini model identifier (e.g. `gemini-2.5-flash`)

---

## Local Development

```powershell
# 1. Install frontend dependencies
cd frontend
npm install

# 2. Run typecheck and start Vite dev server
npm run typecheck
npm run dev
```

### Verification & Production Build
```powershell
cd frontend
npm run typecheck
npm run build
```

### Supabase CLI (Migrations & Edge Functions)
```powershell
# Deploy Edge Functions to the linked Supabase project
npx supabase functions deploy <function-name> --project-ref <project-ref> --no-verify-jwt
```
