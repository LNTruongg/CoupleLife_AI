# CoupleLife AI — Local Development & Acceptance Testing Guide

This guide describes how to run and test the complete CoupleLife AI stack entirely within the consolidated repository:
`D:\2_OJT_AWS\couple-assistant-main_2`

---

## 1. System Architecture & Port Allocation

| Component | Port | Path | Technology |
|---|---|---|---|
| **Frontend** | `5173` | `frontend/` | React 19, TypeScript, Vite, Leaflet |
| **Backend Gateway** | `8080` | `backend/` | FastAPI, SQLAlchemy, SQLite, Pydantic |
| **AI Service** | `8000` | `ai-service/` | FastAPI, POI Discovery, Ranking, OSRM Adapter |
| **Routing Provider** | `443` (Ext) | Configured in `ai-service/` | Public OSRM (`https://router.project-osrm.org`) |

---

## 2. Environment Setup

### A. Python Environment
All backend and AI service dependencies run on Python 3.13:
```powershell
python -m pip install -r backend/requirements.txt
python -m pip install -r ai-service/requirements.txt
```

### B. Database Initialization
The SQLite database `data/couplelife.db` can be generated directly from the verified clean POI dataset:
```powershell
Set-Location 'D:\2_OJT_AWS\couple-assistant-main_2'
python -m backend.app.etl.import_csv
```

### C. Environment Configuration (`.env`)
Create a `.env` file at the root `D:\2_OJT_AWS\couple-assistant-main_2\.env` or in `backend/.env` using the template below:
```ini
# --- Backend Gateway ---
ENV=development
PORT=8080
DATABASE_URL=sqlite:///data/couplelife.db
SECRET_KEY=dev_secret_key_change_in_production_2026
INTERNAL_TOKEN=local_shared_internal_dev_token_2026
AI_SERVICE_URL=http://127.0.0.1:8000

# Proxy Opt-in Flags (Required for local development)
ENABLE_LOCAL_ROUTE_PROXY=true
ROUTE_PROXY_TIMEOUT_SECONDS=20.0
ENABLE_LOCAL_ROUTE_POI_PROXY=true
ROUTE_POI_PROXY_TIMEOUT_SECONDS=20.0
ENABLE_LOCAL_MULTI_WAYPOINT_PROXY=true
MULTI_WAYPOINT_PROXY_TIMEOUT_SECONDS=35.0
ENABLE_LOCAL_ITINERARY_REFINE_PROXY=true
ITINERARY_REFINE_PROXY_TIMEOUT_SECONDS=35.0

# --- AI Itinerary Refinement (Groq free API) ---
AI_PROVIDER=groq
GROQ_API_KEY=
GROQ_MODEL=openai/gpt-oss-20b
GROQ_TIMEOUT_SECONDS=30
GROQ_MAX_RETRIES=2
AI_FALLBACK_ENABLED=true

# --- AI Service ---
INTERNAL_API_SECRET=local_shared_internal_dev_token_2026
EMBED_PROVIDER=sentence_transformers
ROUTING_PROVIDER_URL=https://router.project-osrm.org
ROUTING_TIMEOUT_SECONDS=10.0

# --- Frontend ---
VITE_ROUTING_PROXY_ENDPOINT=/api/v1/routes
```
> **Security Note:** `INTERNAL_TOKEN` in Backend Gateway must exactly match `INTERNAL_API_SECRET` in AI Service.

### Groq setup

Create a Groq account, create an API key, and place it only in `ai-service/.env`:

```env
AI_PROVIDER=groq
GROQ_API_KEY=your_groq_key_here
GROQ_MODEL=openai/gpt-oss-20b
GROQ_TIMEOUT_SECONDS=30
GROQ_MAX_RETRIES=2
AI_FALLBACK_ENABLED=true
```

The key is loaded server-side by the AI service and is never exposed to the frontend. Restart the AI service after changing `.env`. A missing key, rate limit, timeout, or provider failure produces the existing deterministic fallback when `AI_FALLBACK_ENABLED=true`.

---

## 3. Terminal Startup Commands (PowerShell)

Start the three services in separate PowerShell windows in the following order:

### Terminal 1 — AI Service (Port 8000)
```powershell
Set-Location 'D:\2_OJT_AWS\couple-assistant-main_2\ai-service'

$env:INTERNAL_API_SECRET = 'local_shared_internal_dev_token_2026'
$env:EMBED_PROVIDER = 'mock'
$env:ROUTING_PROVIDER_URL = 'https://router.project-osrm.org'

python -m uvicorn server:app --host 127.0.0.1 --port 8000 --reload
```

### Terminal 2 — Backend Gateway (Port 8080)
```powershell
Set-Location 'D:\2_OJT_AWS\couple-assistant-main_2'

$env:ENV = 'development'
$env:INTERNAL_TOKEN = 'local_shared_internal_dev_token_2026'
$env:AI_SERVICE_URL = 'http://127.0.0.1:8000'
$env:ENABLE_LOCAL_ROUTE_PROXY = 'true'
$env:ENABLE_LOCAL_ROUTE_POI_PROXY = 'true'
$env:ENABLE_LOCAL_MULTI_WAYPOINT_PROXY = 'true'
$env:ENABLE_LOCAL_ITINERARY_REFINE_PROXY = 'true'

python -m uvicorn backend.app.main:app --host 127.0.0.1 --port 8080 --reload
```

### Terminal 3 — Frontend (Port 5173)
```powershell
Set-Location 'D:\2_OJT_AWS\couple-assistant-main_2\frontend'

$env:VITE_ROUTING_PROXY_ENDPOINT = '/api/v1/routes'

cmd.exe /c "npm run dev"
```

---

## 4. Health-Check Commands

Run in a 4th PowerShell window or test via browser/curl:

```powershell
# 1. AI Service Health
Invoke-RestMethod -Uri "http://127.0.0.1:8000/health" -Method Get

# 2. Backend Gateway Health
Invoke-RestMethod -Uri "http://127.0.0.1:8080/api/v1/health" -Method Get

# 3. Test Direct A-to-B Gateway Route Proxy
Invoke-RestMethod -Uri "http://127.0.0.1:8080/api/v1/routes" -Method Post -ContentType "application/json" -Body '{"origin":{"latitude":10.77,"longitude":106.7},"destination":{"latitude":10.78,"longitude":106.71}}'
```

---

## 5. Manual Acceptance Testing Sequence

Open your browser at `http://127.0.0.1:5173`:

1. **A → B Route**:
   - In the Itinerary Planner, select:
     - Origin: *Diamond Plaza, Ho Chi Minh City*
     - Destination: *Bitexco Financial Tower, Ho Chi Minh City*
   - Verify: The blue road route displays on the Leaflet map, connecting A and B along actual streets with realistic distance and travel time.
2. **Route-Based POI Discovery**:
   - Click to discover places along the route corridor.
   - Verify: POI cards appear in the list with category badges, scores, and venue markers on the map along the route corridor.
3. **POI Selection**:
   - Select 2–3 cafes/restaurants from the results.
   - Verify: Selected cards and map markers highlight in sync.
4. **Itinerary Draft**:
   - Verify the draft displays the ordered sequence: Origin A → POI 1 → POI 2 → Destination B.
   - Click to remove one POI; verify the draft updates immediately.
5. **Multi-Waypoint Route Calculation**:
   - Trigger multi-waypoint route calculation.
   - Verify: The map draws the road route traversing all intermediate stops. The old A→B route is replaced without duplicate lines.
6. **Route Invalidation & Fallback**:
   - Toggle/remove a stop or modify an endpoint.
   - Verify: The multi-waypoint route clears, falling back to A→B, and prompts for recalculation without stale state.

---

## 6. Troubleshooting

- **`{"detail": "Routing proxy is unavailable."}` (404)**:
  - Verify that `$env:ENABLE_LOCAL_ROUTE_PROXY = 'true'` is set in the Gateway terminal.
  - Verify that `$env:ENV = 'development'` is set in the Gateway terminal.
  - Verify the request comes from `127.0.0.1` / loopback.
- **`{"detail": "Local Routing proxy is not configured."}` (503)**:
  - Verify that `INTERNAL_TOKEN` is set in the Gateway environment and is not empty.
- **`{"detail": "Forbidden: Token xác thực nội bộ..."}` (403)**:
  - The Gateway `INTERNAL_TOKEN` does not match the AI Service `INTERNAL_API_SECRET`. Ensure both strings match.
- **Routing request times out (504)**:
  - Public OSRM (`router.project-osrm.org`) may be congested or your internet connection may be unstable. Retry after a few seconds.

---

## 7. Shutdown Instructions
In each PowerShell terminal, press `Ctrl+C` to terminate the process.
