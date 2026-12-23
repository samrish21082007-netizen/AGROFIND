# AgroFind

**AI Biodiversity & Bio-Acoustic Discovery Platform**  
Built by **Team AgroTech** for **OotyHack 2026**

AgroFind helps researchers, forest rangers, and citizen scientists identify flora and fauna from images, video frames, and field audio recordings—while automatically flagging and spatially clustering potential unknown species across the Nilgiri Biosphere.

---

## Key Features

- **CLIP + Gemini Vision Species Identification** — Classifies uploaded images and live camera/video captures using pretrained OpenAI CLIP (`openai/clip-vit-base-patch32`) cosine similarity (`>= 0.78` Known, `0.55–0.77` Ambiguous, `< 0.55` Unknown Candidate) enhanced with Gemini Vision analysis. Unknown 512-dim embeddings are saved to SQLite automatically.
- **Bio-Acoustic Analysis (`librosa` Mel-Spectrogram & Noise Gate)** — Generates dark-mode Mel-spectrogram PNGs, runs an RMS/bandpass (`500–8000 Hz`) and spectral flatness gate to separate **Biological Signal** from **Environmental Noise**, and displays a clear **taxonomic estimation disclaimer** below AI Explainability on all audio/spectrogram results.
- **DBSCAN Spatial Clustering on an Interactive Map** — Groups unclassified sightings stored in SQLite using `scikit-learn` `DBSCAN(metric="cosine")` and visualizes them on a real **Leaflet / OpenStreetMap** interactive map with color-coded priority markers, hover tooltips, synced popups, zoom controls, and a priority-sorted cluster sidebar.
- **SQLite User Authentication (with Guest / Demo Mode)** — Provides `/login` with a clean **Sign In / Create Account** toggle backed by SQLite using salted `PBKDF2-HMAC-SHA256` password hashing (`hashlib.pbkdf2_hmac`), plus a one-click **Continue as Guest / Demo User** button so evaluators and judges can explore all screens immediately.
- **AgroBot AI Assistant** — Floating context-aware chat drawer on the Analysis & Explainability screen powered by Google Gemini (`gemini-2.5-flash`), grounded in the active sighting's JSON metadata, confidence scores, and acoustic metrics.
- **Scan History & Taxonomic Reports** — Filterable log (`All | Image | Audio | Unknown`) of past scans and submitted “New Species Found” reports persisted in SQLite, with a consistent Dark/Light theme toggle across every screen.

---

## Tech Stack

- **Frontend:** React (Vite), Ant Design, Tailwind CSS, React Router, Leaflet (`leaflet` + `react-leaflet`) with OpenStreetMap tiles
- **Backend:** Python, FastAPI, Uvicorn, Pydantic
- **Database:** SQLite (`backend/agrofind.db`)
- **AI / ML & Audio:** OpenAI CLIP (`transformers` + `torch`), Google Gemini API (`google-genai`), `librosa`, `matplotlib`, `scipy`, `scikit-learn` (DBSCAN)

---

## Project Structure

```text
AGROFIND/
├── frontend/                  # React + Vite frontend
│   ├── public/images/         # Specimen, map, and AgroBot static assets
│   ├── src/
│   │   ├── api.js             # REST API client for FastAPI backend
│   │   ├── components/        # Navbar (with auth badge & theme toggle)
│   │   ├── context/           # ThemeContext, ScanContext, AuthContext
│   │   └── pages/             # HomeScan, ResultExplainability, UnknownClustersMap, HistoryReports, Login
│   ├── .env.example
│   ├── package.json
│   └── vite.config.js         # Proxies /api, /static, /reference to backend
├── backend/                   # FastAPI + SQLite backend
│   ├── main.py                # API routes (predict, clusters, chat, history, report, auth, health)
│   ├── database.py            # SQLite schema, Nilgiri seed data, salted PBKDF2 auth helpers
│   ├── services/
│   │   ├── clip_service.py    # CLIP species classification & embeddings
│   │   ├── audio_service.py   # librosa Mel-spectrogram, noise gate & disclaimer
│   │   ├── cluster_service.py # scikit-learn DBSCAN clustering
│   │   └── chat_service.py    # Google Gemini AgroBot chat
│   ├── reference_images/      # Known reference species images for CLIP
│   ├── .env.example
│   └── requirements.txt
└── .gitignore
```

---

## Setup & Run Instructions

### Prerequisites
- **Python 3.10+** (Python 3.12 recommended)
- **Node.js 18+** and npm
- A Google Gemini API key from [Google AI Studio](https://aistudio.google.com/apikey) (optional for browsing UI/clusters/history; required for AgroBot chat & Gemini-powered analysis)

### 1. Backend (`/backend`)

```bash
cd backend
python -m venv .venv
```

Activate the virtual environment:
- **Windows (PowerShell):** `.\.venv\Scripts\Activate.ps1`
- **macOS / Linux:** `source .venv/bin/activate`

Install dependencies and configure environment variables:
```bash
pip install -r requirements.txt
cp .env.example .env
```
Open `backend/.env` and set your real `GEMINI_API_KEY`:
```env
GEMINI_API_KEY=your_gemini_api_key_here
PORT=8000
CORS_ORIGINS=http://localhost:5173,http://127.0.0.1:5173
```

Start the FastAPI server:
```bash
uvicorn main:app --reload --port 8000
```

> The first image scan automatically downloads `openai/clip-vit-base-patch32` from Hugging Face.

### 2. Frontend (`/frontend`)

In a second terminal:
```bash
cd frontend
npm install
npm run dev
```
*(On Windows PowerShell where script execution policy blocks `npm.ps1`, use `npm.cmd install` and `npm.cmd run dev`.)*

If deploying the frontend separately from the backend, copy `frontend/.env.example` to `frontend/.env` and point `VITE_API_URL` (or `VITE_API_BASE_URL`) at your deployed backend URL.

Open **http://localhost:5173** in your browser. For immediate evaluation without creating an account, click **Sign In → Continue as Guest / Demo User** (all pages are also directly accessible).

---

## API Overview

| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `POST` | `/api/predict/image` | CLIP (+ Gemini Vision) species identification & unknown embedding storage |
| `POST` | `/api/predict/audio` | `librosa` Mel-spectrogram PNG, RMS/bandpass noise check, prediction & disclaimer |
| `GET` | `/api/clusters` | Runs `scikit-learn` DBSCAN on stored unknown embeddings with GPS centroids |
| `POST` | `/api/chat` | Sends user question + sighting JSON to Gemini (`gemini-2.5-flash`) |
| `GET` | `/api/history` | Returns all past scans and submitted “New Species Found” reports |
| `POST` | `/api/report` | Saves a “New Species Found” report to SQLite |
| `POST` | `/api/auth/register` | Creates a user account with salted `PBKDF2-HMAC-SHA256` password hash |
| `POST` | `/api/auth/login` | Verifies credentials and returns user info + session token |
| `GET` | `/api/health` | Backend readiness and Gemini API configuration status |

---

## Database & Deployment Note

AgroFind uses **SQLite** (`backend/agrofind.db`) for zero-configuration, lightweight deployment and hackathon evaluation. On ephemeral or free-tier container hosting (e.g., Render/Railway free instances without a persistent disk), the SQLite database file and temporary uploads may reset when the container restarts. On startup, the backend automatically re-initializes the schema and seeds representative Nilgiri Biosphere sample scans, clusters, and reports.

---

*This website was built by **Team AgroTech** for **OotyHack 2026**.*
