"""AgroFind FastAPI Backend — Biodiversity Discovery Platform."""

from __future__ import annotations

import json
import logging
import os
import secrets
import shutil
import uuid
from contextlib import asynccontextmanager
from pathlib import Path
from typing import Any, Dict, List, Optional

from dotenv import load_dotenv
from fastapi import FastAPI, File, Form, HTTPException, Query, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

BASE_DIR = Path(__file__).resolve().parent
load_dotenv(BASE_DIR / ".env")

from database import (
    authenticate_user,
    create_user,
    get_all_reports,
    get_all_scans,
    init_db,
    insert_report,
    insert_scan,
)
from services.audio_service import analyze_audio
from services.chat_service import GEMINI_MODEL, ask_agrobot
from services.clip_service import MODEL_NAME as CLIP_MODEL_NAME, clip_service
from services.cluster_service import run_dbscan_clusters

logging.basicConfig(level=logging.INFO, format="%(asctime)s | %(levelname)s | %(name)s | %(message)s")
logger = logging.getLogger("agrofind.api")

UPLOADS_DIR = BASE_DIR / "uploads"
IMAGES_DIR = UPLOADS_DIR / "images"
AUDIO_DIR = UPLOADS_DIR / "audio"
SPECTROGRAMS_DIR = UPLOADS_DIR / "spectrograms"
for folder in (IMAGES_DIR, AUDIO_DIR, SPECTROGRAMS_DIR):
    folder.mkdir(parents=True, exist_ok=True)


@asynccontextmanager
async def lifespan(_: FastAPI):
    init_db()
    logger.info("AgroFind SQLite database initialized at %s", BASE_DIR / "agrofind.db")
    yield


app = FastAPI(
    title="AgroFind API",
    description="Lightweight backend API for AgroFind biodiversity discovery (Gemini API, SQLite, pure-Python DBSCAN).",
    version="1.0.0",
    lifespan=lifespan,
)

raw_origins = os.getenv("CORS_ORIGINS", "http://localhost:5173,http://127.0.0.1:5173")
allowed_origins = [o.strip() for o in raw_origins.split(",") if o.strip()]

app.add_middleware(
    CORSMiddleware,
    allow_origins=allowed_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.mount("/static", StaticFiles(directory=str(UPLOADS_DIR)), name="static")
REF_DIR = BASE_DIR / "reference_images"
if REF_DIR.exists():
    app.mount("/reference", StaticFiles(directory=str(REF_DIR)), name="reference")


# ---------------------------------------------------------------------------
# Request Schemas
# ---------------------------------------------------------------------------
class ChatRequest(BaseModel):
    question: str = Field(..., min_length=1, description="User question for AgroBot")
    sighting: Optional[Dict[str, Any]] = Field(default=None, description="Sighting JSON context")
    history: Optional[List[Dict[str, str]]] = Field(default=None, description="Recent chat messages")


class ReportRequest(BaseModel):
    scan_id: Optional[int] = None
    cluster_id: Optional[int] = None
    title: str = Field(..., min_length=1)
    summary: str = Field(..., min_length=1)
    assigned_to: str = "Nilgiri Biodiversity Board"


class RegisterRequest(BaseModel):
    full_name: str = Field(..., min_length=1)
    email: str = Field(..., min_length=3)
    password: str = Field(..., min_length=6)


class LoginRequest(BaseModel):
    email: str = Field(..., min_length=3)
    password: str = Field(..., min_length=1)


# ---------------------------------------------------------------------------
# Health
# ---------------------------------------------------------------------------
@app.get("/api/health")
def health_check() -> Dict[str, Any]:
    gemini_key = os.getenv("GEMINI_API_KEY", "").strip()
    return {
        "status": "ok",
        "clip_model": CLIP_MODEL_NAME,
        "gemini_model": GEMINI_MODEL,
        "gemini_configured": bool(gemini_key and gemini_key != "your_gemini_api_key_here"),
    }


# ---------------------------------------------------------------------------
# 1. POST /api/predict/image
# ---------------------------------------------------------------------------
@app.post("/api/predict/image")
async def predict_image(
    file: UploadFile = File(...),
    latitude: Optional[float] = Form(default=11.4102),
    longitude: Optional[float] = Form(default=76.6950),
    location_name: Optional[str] = Form(default="Nilgiri Biosphere"),
    elevation_m: Optional[int] = Form(default=2040),
) -> Dict[str, Any]:
    """Analyze image via Google Gemini Vision API (no local PyTorch/CLIP required)."""
    ext = Path(file.filename or "specimen.jpg").suffix.lower()
    if ext not in {".jpg", ".jpeg", ".png", ".webp", ".bmp"}:
        ext = ".jpg"

    unique_id = uuid.uuid4().hex[:10]
    saved_name = f"img_{unique_id}{ext}"
    saved_path = IMAGES_DIR / saved_name

    with saved_path.open("wb") as buffer:
        shutil.copyfileobj(file.file, buffer)

    try:
        prediction, embedding = clip_service.predict(saved_path)
    except RuntimeError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except Exception as exc:
        logger.exception("Image prediction failed")
        raise HTTPException(status_code=500, detail=str(exc)) from exc

    media_url = f"/static/images/{saved_name}"
    embedding_json = json.dumps(embedding) if prediction["is_unknown"] == 1 else None

    saved_row = insert_scan(
        {
            "modality": "Image",
            "filename": file.filename or saved_name,
            "media_url": media_url,
            "spectrogram_url": None,
            "predicted_species": prediction["predicted_species"],
            "common_name": prediction["common_name"],
            "scientific_name": prediction["scientific_name"],
            "origin": prediction["origin"],
            "taxonomy": prediction["taxonomy"],
            "habitat": prediction["habitat"],
            "status": prediction["status"],
            "confidence": prediction["confidence"],
            "raw_cosine_similarity": prediction["raw_cosine_similarity"],
            "plausibility_score": prediction["plausibility_score"],
            "explanation": prediction["explanation"],
            "closest_known_match": prediction["closest_known_match"],
            "closest_known_score": prediction["closest_known_score"],
            "latitude": latitude,
            "longitude": longitude,
            "location_name": location_name,
            "elevation_m": elevation_m,
            "embedding_json": embedding_json,
            "cluster_id": None,
            "is_unknown": prediction["is_unknown"],
        }
    )

    cluster_id = None
    if prediction["is_unknown"] == 1:
        # Refresh DBSCAN assignments so the newly saved unknown scan gets its cluster ID immediately
        cluster_summary = run_dbscan_clusters()
        for c in cluster_summary["clusters"]:
            if any(p["id"] == saved_row["id"] for p in c["points"]):
                cluster_id = c["cluster_id"]
                break
        saved_row["cluster_id"] = cluster_id

    return {
        **saved_row,
        "top_matches": prediction["top_matches"],
        "model": prediction["model"],
        "thresholds": prediction["thresholds"],
        "embedding_saved": bool(embedding_json),
    }


# ---------------------------------------------------------------------------
# 2. POST /api/predict/audio
# ---------------------------------------------------------------------------
@app.post("/api/predict/audio")
async def predict_audio(
    file: UploadFile = File(...),
    latitude: Optional[float] = Form(default=11.4102),
    longitude: Optional[float] = Form(default=76.6950),
    location_name: Optional[str] = Form(default="Nilgiri Biosphere"),
    elevation_m: Optional[int] = Form(default=2040),
) -> Dict[str, Any]:
    """Analyze audio via Gemini API + stdlib WAV metrics and save a spectrogram preview PNG."""
    ext = Path(file.filename or "recording.wav").suffix.lower()
    if ext not in {".wav", ".mp3", ".ogg", ".flac", ".m4a"}:
        ext = ".wav"

    unique_id = uuid.uuid4().hex[:10]
    saved_name = f"aud_{unique_id}{ext}"
    saved_path = AUDIO_DIR / saved_name

    with saved_path.open("wb") as buffer:
        shutil.copyfileobj(file.file, buffer)

    try:
        prediction, embedding = analyze_audio(saved_path, output_stem=f"aud_{unique_id}")
    except RuntimeError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except Exception as exc:
        logger.exception("Audio analysis failed")
        raise HTTPException(status_code=500, detail=f"Audio processing error: {exc}") from exc

    embedding_json = json.dumps(embedding) if (prediction["is_unknown"] == 1 and embedding is not None) else None

    saved_row = insert_scan(
        {
            "modality": "Audio",
            "filename": file.filename or saved_name,
            "media_url": f"/static/audio/{saved_name}",
            "spectrogram_url": prediction["spectrogram_url"],
            "predicted_species": prediction["predicted_species"],
            "common_name": prediction["common_name"],
            "scientific_name": prediction["scientific_name"],
            "origin": prediction["origin"],
            "taxonomy": prediction["taxonomy"],
            "habitat": prediction["habitat"],
            "status": prediction["status"],
            "confidence": prediction["confidence"],
            "raw_cosine_similarity": prediction["raw_cosine_similarity"],
            "plausibility_score": prediction["plausibility_score"],
            "explanation": prediction["explanation"],
            "closest_known_match": prediction["closest_known_match"],
            "closest_known_score": prediction["closest_known_score"],
            "noise_check_label": prediction["noise_check_label"],
            "signal_rms": prediction["signal_rms"],
            "bandpass_ratio": prediction["bandpass_ratio"],
            "peak_freq_hz": prediction["peak_freq_hz"],
            "snr_db": prediction["snr_db"],
            "duration_sec": prediction["duration_sec"],
            "sample_rate": prediction["sample_rate"],
            "latitude": latitude,
            "longitude": longitude,
            "location_name": location_name,
            "elevation_m": elevation_m,
            "embedding_json": embedding_json,
            "cluster_id": None,
            "is_unknown": prediction["is_unknown"],
        }
    )

    if prediction["is_unknown"] == 1:
        cluster_summary = run_dbscan_clusters()
        for c in cluster_summary["clusters"]:
            if any(p["id"] == saved_row["id"] for p in c["points"]):
                saved_row["cluster_id"] = c["cluster_id"]
                break

    return {
        **saved_row,
        "is_biological_signal": prediction["is_biological_signal"],
        "spectral_flatness": prediction["spectral_flatness"],
        "disclaimer": prediction["disclaimer"],
        "embedding_saved": bool(embedding_json),
    }


# ---------------------------------------------------------------------------
# 3. GET /api/clusters
# ---------------------------------------------------------------------------
@app.get("/api/clusters")
def get_clusters(
    eps: float = Query(default=0.35, gt=0.0, le=2.0),
    min_samples: int = Query(default=2, ge=1, le=20),
) -> Dict[str, Any]:
    """Run lightweight cosine DBSCAN on stored unknown embeddings in SQLite."""
    try:
        return run_dbscan_clusters(eps=eps, min_samples=min_samples)
    except Exception as exc:
        logger.exception("Clustering failed")
        raise HTTPException(status_code=500, detail=str(exc)) from exc


# ---------------------------------------------------------------------------
# 4. POST /api/chat
# ---------------------------------------------------------------------------
@app.post("/api/chat")
def chat_with_agrobot(payload: ChatRequest) -> Dict[str, Any]:
    """Forward user question + sighting JSON to Google Gemini (gemini-2.5-flash)."""
    try:
        return ask_agrobot(
            question=payload.question,
            sighting=payload.sighting,
            history=payload.history,
        )
    except RuntimeError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except Exception as exc:
        logger.exception("Gemini chat failed")
        raise HTTPException(status_code=500, detail=f"Gemini API error: {exc}") from exc


# ---------------------------------------------------------------------------
# 5. GET /api/history
# ---------------------------------------------------------------------------
@app.get("/api/history")
def get_history() -> Dict[str, Any]:
    """Return all past scans and submitted unknown species reports from SQLite."""
    scans = get_all_scans()
    reports = get_all_reports()
    return {
        "scans": scans,
        "reports": reports,
        "total_scans": len(scans),
        "total_reports": len(reports),
    }


# ---------------------------------------------------------------------------
# Helper: POST /api/report (wired to "Report New Species" button)
# ---------------------------------------------------------------------------
@app.post("/api/report")
def create_report(payload: ReportRequest) -> Dict[str, Any]:
    """Persist a 'New Species Found' report to SQLite."""
    return insert_report(
        scan_id=payload.scan_id,
        cluster_id=payload.cluster_id,
        title=payload.title,
        summary=payload.summary,
        assigned_to=payload.assigned_to,
    )


# ---------------------------------------------------------------------------
# Auth: POST /api/auth/register & POST /api/auth/login
# ---------------------------------------------------------------------------
@app.post("/api/auth/register")
def register_user(payload: RegisterRequest) -> Dict[str, Any]:
    """Validate and insert a new user into SQLite with PBKDF2-HMAC-SHA256 hash."""
    email = payload.email.strip().lower()
    full_name = payload.full_name.strip()

    if not full_name:
        raise HTTPException(status_code=400, detail="Full name is required.")
    if "@" not in email or "." not in email.split("@")[-1]:
        raise HTTPException(status_code=400, detail="Please enter a valid email address.")
    if len(payload.password) < 6:
        raise HTTPException(status_code=400, detail="Password must be at least 6 characters.")

    try:
        user = create_user(full_name=full_name, email=email, password=payload.password)
    except ValueError as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc

    return {
        "user": user,
        "token": secrets.token_urlsafe(32),
        "message": "Account created successfully.",
    }


@app.post("/api/auth/login")
def login_user(payload: LoginRequest) -> Dict[str, Any]:
    """Verify email and salted PBKDF2-HMAC-SHA256 password hash against SQLite."""
    user = authenticate_user(email=payload.email, password=payload.password)
    if user is None:
        raise HTTPException(status_code=401, detail="Invalid email or password.")

    return {
        "user": user,
        "token": secrets.token_urlsafe(32),
        "message": "Signed in successfully.",
    }


if __name__ == "__main__":
    import uvicorn

    port = int(os.getenv("PORT", "8000"))
    uvicorn.run("main:app", host="0.0.0.0", port=port, reload=True)
