"""SQLite database setup, schema management, and initial Nilgiri seed data."""

from __future__ import annotations

import hashlib
import hmac
import json
import math
import secrets
import sqlite3
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, List, Optional

BASE_DIR = Path(__file__).resolve().parent
DB_PATH = BASE_DIR / "agrofind.db"


def get_connection() -> sqlite3.Connection:
    conn = sqlite3.connect(str(DB_PATH), check_same_thread=False)
    conn.row_factory = sqlite3.Row
    return conn


def _make_seeded_embedding(seed_idx: int, dim: int = 512, spread: float = 0.01) -> List[float]:
    """Deterministic unit-normalized 512-d vector so initial DBSCAN clusters work cleanly."""
    base_vec = [0.0] * dim
    # Put dominant orthogonal energy in cluster-specific subspace bins
    start = (seed_idx * 32) % (dim - 32)
    for i in range(32):
        base_vec[start + i] = math.cos((i + 1) * 0.43 + seed_idx)
    # Deterministic small variation per sample
    for i in range(dim):
        base_vec[i] += spread * math.sin((i + 1) * 0.17 + seed_idx * 3.1)
    norm = math.sqrt(sum(v * v for v in base_vec)) or 1.0
    return [round(v / norm, 6) for v in base_vec]


def _jitter_embedding(base: List[float], salt: float, spread: float = 0.012) -> List[float]:
    vec = [v + spread * math.sin((i + 1) * 0.37 + salt * 7.3) for i, v in enumerate(base)]
    norm = math.sqrt(sum(v * v for v in vec)) or 1.0
    return [round(v / norm, 6) for v in vec]


def init_db() -> None:
    """Create tables if missing and seed representative Nilgiri Biosphere records once."""
    conn = get_connection()
    cur = conn.cursor()

    cur.execute(
        """
        CREATE TABLE IF NOT EXISTS scans (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            scan_code TEXT UNIQUE NOT NULL,
            modality TEXT NOT NULL,
            filename TEXT,
            media_url TEXT,
            spectrogram_url TEXT,
            predicted_species TEXT NOT NULL,
            common_name TEXT,
            scientific_name TEXT,
            origin TEXT,
            taxonomy TEXT,
            habitat TEXT,
            status TEXT NOT NULL,
            confidence REAL NOT NULL,
            raw_cosine_similarity REAL,
            plausibility_score REAL,
            explanation TEXT,
            closest_known_match TEXT,
            closest_known_score REAL,
            noise_check_label TEXT,
            signal_rms REAL,
            bandpass_ratio REAL,
            peak_freq_hz REAL,
            snr_db REAL,
            duration_sec REAL,
            sample_rate INTEGER,
            latitude REAL,
            longitude REAL,
            location_name TEXT,
            elevation_m INTEGER,
            embedding_json TEXT,
            cluster_id INTEGER,
            is_unknown INTEGER DEFAULT 0,
            created_at TEXT NOT NULL
        )
        """
    )

    cur.execute(
        """
        CREATE TABLE IF NOT EXISTS reports (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            report_code TEXT UNIQUE NOT NULL,
            scan_id INTEGER,
            cluster_id INTEGER,
            title TEXT NOT NULL,
            summary TEXT NOT NULL,
            status TEXT NOT NULL,
            status_tone TEXT NOT NULL DEFAULT 'mystery',
            assigned_to TEXT NOT NULL,
            created_at TEXT NOT NULL,
            updated_at TEXT NOT NULL,
            FOREIGN KEY (scan_id) REFERENCES scans (id)
        )
        """
    )

    cur.execute(
        """
        CREATE TABLE IF NOT EXISTS users (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            full_name TEXT NOT NULL,
            email TEXT UNIQUE NOT NULL,
            password_hash TEXT NOT NULL,
            created_at TEXT NOT NULL
        )
        """
    )

    existing = cur.execute("SELECT COUNT(*) FROM scans").fetchone()[0]
    if existing == 0:
        _seed_initial_data(cur)

    conn.commit()
    conn.close()


def _seed_initial_data(cur: sqlite3.Cursor) -> None:
    c1_base = _make_seeded_embedding(seed_idx=1)  # Avalanche nocturnal call
    c2_base = _make_seeded_embedding(seed_idx=5)  # Pykara terrestrial orchid
    c3_base = _make_seeded_embedding(seed_idx=9)  # Doddabetta bush frog

    seeded_scans = [
        # Cluster #1: 4 unknown nocturnal audio sightings near Avalanche Reserve
        {
            "scan_code": "SCAN-2026-1223-01",
            "modality": "Audio",
            "filename": "avalanche_call_01.wav",
            "media_url": "/images/raorchestes_frog.png",
            "spectrogram_url": None,
            "predicted_species": "Unknown Amphibian Call",
            "common_name": "Unmatched Nocturnal Amphibian",
            "scientific_name": "Anura sp. (Avalanche)",
            "origin": "Origin: Endemic Candidate • Western Ghats (Nilgiris)",
            "taxonomy": "Amphibia • Rhacophoridae (Unconfirmed)",
            "habitat": "High-Altitude Shola Stream (2,080m)",
            "status": "Unknown Candidate",
            "confidence": 0.34,
            "raw_cosine_similarity": 0.34,
            "plausibility_score": 0.92,
            "explanation": "Recurring 4.2 kHz nocturnal amphibian call recorded across 4 stations within a 1.2 km radius of Avalanche Reserve. Spectral harmonics fall outside cataloged Nilgiri anuran templates.",
            "closest_known_match": "Raorchestes signatus",
            "closest_known_score": 0.49,
            "noise_check_label": "Biological Signal",
            "signal_rms": 0.082,
            "bandpass_ratio": 0.74,
            "peak_freq_hz": 4210.0,
            "snr_db": 18.4,
            "duration_sec": 14.2,
            "sample_rate": 48000,
            "latitude": 11.3189,
            "longitude": 76.5944,
            "location_name": "Avalanche Reserve",
            "elevation_m": 2080,
            "embedding_json": json.dumps(_jitter_embedding(c1_base, 1.1)),
            "cluster_id": 1,
            "is_unknown": 1,
            "created_at": "2026-12-23T05:10:00+05:30",
        },
        {
            "scan_code": "SCAN-2026-1222-07",
            "modality": "Audio",
            "filename": "avalanche_call_02.wav",
            "media_url": "/images/raorchestes_frog.png",
            "spectrogram_url": None,
            "predicted_species": "Unknown Amphibian Call",
            "common_name": "Unmatched Nocturnal Amphibian",
            "scientific_name": "Anura sp. (Avalanche)",
            "origin": "Origin: Endemic Candidate • Western Ghats (Nilgiris)",
            "taxonomy": "Amphibia • Rhacophoridae (Unconfirmed)",
            "habitat": "High-Altitude Shola Stream (2,055m)",
            "status": "Unknown Candidate",
            "confidence": 0.36,
            "raw_cosine_similarity": 0.36,
            "plausibility_score": 0.90,
            "explanation": "Harmonic double-pulse signature matches Station 01 recording at Avalanche Reserve. Biological energy ratio confirms live vocalization above wind floor.",
            "closest_known_match": "Raorchestes tinniens",
            "closest_known_score": 0.46,
            "noise_check_label": "Biological Signal",
            "signal_rms": 0.075,
            "bandpass_ratio": 0.71,
            "peak_freq_hz": 4180.0,
            "snr_db": 16.9,
            "duration_sec": 11.8,
            "sample_rate": 48000,
            "latitude": 11.3214,
            "longitude": 76.5988,
            "location_name": "Avalanche Reserve",
            "elevation_m": 2055,
            "embedding_json": json.dumps(_jitter_embedding(c1_base, 1.8)),
            "cluster_id": 1,
            "is_unknown": 1,
            "created_at": "2026-12-22T22:15:00+05:30",
        },
        {
            "scan_code": "SCAN-2026-1221-14",
            "modality": "Audio",
            "filename": "avalanche_call_03.wav",
            "media_url": "/images/raorchestes_frog.png",
            "spectrogram_url": None,
            "predicted_species": "Unknown Amphibian Call",
            "common_name": "Unmatched Nocturnal Amphibian",
            "scientific_name": "Anura sp. (Avalanche)",
            "origin": "Origin: Endemic Candidate • Western Ghats (Nilgiris)",
            "taxonomy": "Amphibia • Rhacophoridae (Unconfirmed)",
            "habitat": "Montane Mist Valley (2,110m)",
            "status": "Unknown Candidate",
            "confidence": 0.33,
            "raw_cosine_similarity": 0.33,
            "plausibility_score": 0.91,
            "explanation": "Third overlapping acoustic capture near Avalanche ridge. Strong tonal peak at 4.24 kHz indicates repeated nocturnal calling site.",
            "closest_known_match": "Raorchestes signatus",
            "closest_known_score": 0.44,
            "noise_check_label": "Biological Signal",
            "signal_rms": 0.088,
            "bandpass_ratio": 0.78,
            "peak_freq_hz": 4240.0,
            "snr_db": 19.2,
            "duration_sec": 16.0,
            "sample_rate": 48000,
            "latitude": 11.3162,
            "longitude": 76.5910,
            "location_name": "Avalanche Reserve",
            "elevation_m": 2110,
            "embedding_json": json.dumps(_jitter_embedding(c1_base, 2.4)),
            "cluster_id": 1,
            "is_unknown": 1,
            "created_at": "2026-12-21T23:40:00+05:30",
        },
        {
            "scan_code": "SCAN-2026-1220-19",
            "modality": "Audio",
            "filename": "avalanche_call_04.wav",
            "media_url": "/images/raorchestes_frog.png",
            "spectrogram_url": None,
            "predicted_species": "Unknown Amphibian Call",
            "common_name": "Unmatched Nocturnal Amphibian",
            "scientific_name": "Anura sp. (Avalanche)",
            "origin": "Origin: Endemic Candidate • Western Ghats (Nilgiris)",
            "taxonomy": "Amphibia • Rhacophoridae (Unconfirmed)",
            "habitat": "High-Altitude Shola Stream (2,030m)",
            "status": "Unknown Candidate",
            "confidence": 0.35,
            "raw_cosine_similarity": 0.35,
            "plausibility_score": 0.89,
            "explanation": "Fourth independent call signature logged inside the Avalanche corridor. Clustered tightly with earlier nocturnal recordings.",
            "closest_known_match": "Raorchestes signatus",
            "closest_known_score": 0.47,
            "noise_check_label": "Biological Signal",
            "signal_rms": 0.069,
            "bandpass_ratio": 0.69,
            "peak_freq_hz": 4195.0,
            "snr_db": 15.8,
            "duration_sec": 10.5,
            "sample_rate": 48000,
            "latitude": 11.3175,
            "longitude": 76.5972,
            "location_name": "Avalanche Reserve",
            "elevation_m": 2030,
            "embedding_json": json.dumps(_jitter_embedding(c1_base, 3.0)),
            "cluster_id": 1,
            "is_unknown": 1,
            "created_at": "2026-12-20T21:55:00+05:30",
        },
        # Cluster #2: 2 unknown orchid images near Pykara Falls
        {
            "scan_code": "SCAN-2026-1220-05",
            "modality": "Image",
            "filename": "pykara_orchid_01.png",
            "media_url": "/images/shola_orchid.png",
            "spectrogram_url": None,
            "predicted_species": "Calanthe sylvatica (Variant)",
            "common_name": "Unclassified Terrestrial Orchid",
            "scientific_name": "Orchidaceae sp. (Pykara)",
            "origin": "Origin: Endemic Candidate • Western Ghats (Nilgiris)",
            "taxonomy": "Plantae • Orchidaceae",
            "habitat": "Shaded Mossy Bank (1,920m)",
            "status": "Unknown Candidate",
            "confidence": 0.46,
            "raw_cosine_similarity": 0.46,
            "plausibility_score": 0.87,
            "explanation": "Two independent macro photographs show an uncataloged terrestrial orchid labellum structure along shaded mossy banks. Mycorrhizal understory conditions match regional Orchidaceae ecology.",
            "closest_known_match": "Calanthe sylvatica",
            "closest_known_score": 0.54,
            "noise_check_label": None,
            "signal_rms": None,
            "bandpass_ratio": None,
            "peak_freq_hz": None,
            "snr_db": None,
            "duration_sec": None,
            "sample_rate": None,
            "latitude": 11.4612,
            "longitude": 76.6011,
            "location_name": "Pykara Falls",
            "elevation_m": 1920,
            "embedding_json": json.dumps(_jitter_embedding(c2_base, 4.1)),
            "cluster_id": 2,
            "is_unknown": 1,
            "created_at": "2026-12-20T14:20:00+05:30",
        },
        {
            "scan_code": "SCAN-2026-1219-11",
            "modality": "Image",
            "filename": "pykara_orchid_02.png",
            "media_url": "/images/shola_orchid.png",
            "spectrogram_url": None,
            "predicted_species": "Orchidaceae sp. (Pykara)",
            "common_name": "Unclassified Terrestrial Orchid",
            "scientific_name": "Orchidaceae sp. (Pykara)",
            "origin": "Origin: Endemic Candidate • Western Ghats (Nilgiris)",
            "taxonomy": "Plantae • Orchidaceae",
            "habitat": "Shaded Mossy Bank (1,905m)",
            "status": "Unknown Candidate",
            "confidence": 0.44,
            "raw_cosine_similarity": 0.44,
            "plausibility_score": 0.85,
            "explanation": "Petal venation and spur length diverge from cataloged Calanthe reference specimens. Flagged for herbarium voucher comparison during bloom window.",
            "closest_known_match": "Calanthe sylvatica",
            "closest_known_score": 0.52,
            "noise_check_label": None,
            "signal_rms": None,
            "bandpass_ratio": None,
            "peak_freq_hz": None,
            "snr_db": None,
            "duration_sec": None,
            "sample_rate": None,
            "latitude": 11.4630,
            "longitude": 76.6048,
            "location_name": "Pykara Falls",
            "elevation_m": 1905,
            "embedding_json": json.dumps(_jitter_embedding(c2_base, 4.9)),
            "cluster_id": 2,
            "is_unknown": 1,
            "created_at": "2026-12-19T16:05:00+05:30",
        },
        # Cluster #3: 3 unknown bush frog sightings near Doddabetta Peak
        {
            "scan_code": "SCAN-2026-1223-09",
            "modality": "Image",
            "filename": "raorchestes_doddabetta_01.png",
            "media_url": "/images/raorchestes_frog.png",
            "spectrogram_url": None,
            "predicted_species": "Raorchestes sp. nov.",
            "common_name": "Nilgiri Bush Frog Candidate",
            "scientific_name": "Raorchestes sp. nov.",
            "origin": "Origin: Endemic Candidate • Western Ghats (Nilgiris)",
            "taxonomy": "Amphibia • Rhacophoridae",
            "habitat": "Upper Shola Edge (2,040m)",
            "status": "Unknown Candidate",
            "confidence": 0.38,
            "raw_cosine_similarity": 0.38,
            "plausibility_score": 0.91,
            "explanation": "Acoustic call harmonics and dorsal tubercle patterns diverge significantly from all 64 cataloged Raorchestes species in the Nilgiri Biosphere. However, microhabitat humidity, elevation (2,040m), and nocturnal activity match expected amphibian ecology for this ridge.",
            "closest_known_match": "Raorchestes signatus",
            "closest_known_score": 0.61,
            "noise_check_label": None,
            "signal_rms": None,
            "bandpass_ratio": None,
            "peak_freq_hz": None,
            "snr_db": None,
            "duration_sec": None,
            "sample_rate": None,
            "latitude": 11.4102,
            "longitude": 76.6950,
            "location_name": "Doddabetta Peak",
            "elevation_m": 2040,
            "embedding_json": json.dumps(_jitter_embedding(c3_base, 6.1)),
            "cluster_id": 3,
            "is_unknown": 1,
            "created_at": "2026-12-23T06:42:00+05:30",
        },
        {
            "scan_code": "SCAN-2026-1222-02",
            "modality": "Image",
            "filename": "raorchestes_doddabetta_02.png",
            "media_url": "/images/raorchestes_frog.png",
            "spectrogram_url": None,
            "predicted_species": "Raorchestes sp. nov.",
            "common_name": "Nilgiri Bush Frog Candidate",
            "scientific_name": "Raorchestes sp. nov.",
            "origin": "Origin: Endemic Candidate • Western Ghats (Nilgiris)",
            "taxonomy": "Amphibia • Rhacophoridae",
            "habitat": "Upper Shola Edge (2,090m)",
            "status": "Unknown Candidate",
            "confidence": 0.41,
            "raw_cosine_similarity": 0.41,
            "plausibility_score": 0.89,
            "explanation": "Dorsal green-mottled tubercle morphology closely matches the Doddabetta Cluster #3 candidate within 1.1 km.",
            "closest_known_match": "Raorchestes signatus",
            "closest_known_score": 0.59,
            "noise_check_label": None,
            "signal_rms": None,
            "bandpass_ratio": None,
            "peak_freq_hz": None,
            "snr_db": None,
            "duration_sec": None,
            "sample_rate": None,
            "latitude": 11.4068,
            "longitude": 76.6992,
            "location_name": "Doddabetta Peak",
            "elevation_m": 2090,
            "embedding_json": json.dumps(_jitter_embedding(c3_base, 6.7)),
            "cluster_id": 3,
            "is_unknown": 1,
            "created_at": "2026-12-22T05:50:00+05:30",
        },
        {
            "scan_code": "SCAN-2026-1221-04",
            "modality": "Audio",
            "filename": "raorchestes_doddabetta_call.wav",
            "media_url": "/images/raorchestes_frog.png",
            "spectrogram_url": None,
            "predicted_species": "Raorchestes sp. nov.",
            "common_name": "Nilgiri Bush Frog Candidate",
            "scientific_name": "Raorchestes sp. nov.",
            "origin": "Origin: Endemic Candidate • Western Ghats (Nilgiris)",
            "taxonomy": "Amphibia • Rhacophoridae",
            "habitat": "Upper Shola Edge (2,020m)",
            "status": "Unknown Candidate",
            "confidence": 0.37,
            "raw_cosine_similarity": 0.37,
            "plausibility_score": 0.90,
            "explanation": "Bush frog sighting combining dorsal imagery and acoustic call harmonics below 40% match against known Nilgiri reference templates.",
            "closest_known_match": "Raorchestes signatus",
            "closest_known_score": 0.56,
            "noise_check_label": "Biological Signal",
            "signal_rms": 0.091,
            "bandpass_ratio": 0.76,
            "peak_freq_hz": 3890.0,
            "snr_db": 17.6,
            "duration_sec": 9.4,
            "sample_rate": 48000,
            "latitude": 11.4125,
            "longitude": 76.6921,
            "location_name": "Doddabetta Peak",
            "elevation_m": 2020,
            "embedding_json": json.dumps(_jitter_embedding(c3_base, 7.2)),
            "cluster_id": 3,
            "is_unknown": 1,
            "created_at": "2026-12-21T20:10:00+05:30",
        },
        # Known & Ambiguous history scans (matching Stitch History screen)
        {
            "scan_code": "SCAN-2026-1222-12",
            "modality": "Audio",
            "filename": "coonoor_thrush_dawn.wav",
            "media_url": "/images/malabar_whistling_thrush.png",
            "spectrogram_url": None,
            "predicted_species": "Malabar Whistling Thrush",
            "common_name": "Malabar Whistling Thrush",
            "scientific_name": "Myophonus horsfieldii",
            "origin": "Origin: Endemic • Western Ghats",
            "taxonomy": "Aves • Muscicapidae",
            "habitat": "Shola Stream Canopy (1,850m)",
            "status": "Known",
            "confidence": 0.94,
            "raw_cosine_similarity": 0.94,
            "plausibility_score": 0.97,
            "explanation": "Complex flute-like dawn vocalizations with 2.1–4.8 kHz gliding harmonics align with verified Malabar Whistling Thrush recordings along shaded Coonoor streams.",
            "closest_known_match": "Myophonus horsfieldii",
            "closest_known_score": 0.94,
            "noise_check_label": "Biological Signal",
            "signal_rms": 0.112,
            "bandpass_ratio": 0.84,
            "peak_freq_hz": 3120.0,
            "snr_db": 22.1,
            "duration_sec": 12.6,
            "sample_rate": 48000,
            "latitude": 11.3530,
            "longitude": 76.7959,
            "location_name": "Coonoor Shola",
            "elevation_m": 1850,
            "embedding_json": None,
            "cluster_id": None,
            "is_unknown": 0,
            "created_at": "2026-12-22T06:15:00+05:30",
        },
        {
            "scan_code": "SCAN-2026-1221-08",
            "modality": "Image",
            "filename": "mukurthi_tahr.png",
            "media_url": "/images/nilgiri_tahr.png",
            "spectrogram_url": None,
            "predicted_species": "Nilgiri Tahr",
            "common_name": "Nilgiri Tahr",
            "scientific_name": "Nilgiritragus hylocrius",
            "origin": "Origin: Native Endemic • Western Ghats",
            "taxonomy": "Mammalia • Bovidae",
            "habitat": "Montane Grasslands (2,100m)",
            "status": "Known",
            "confidence": 0.97,
            "raw_cosine_similarity": 0.97,
            "plausibility_score": 0.98,
            "explanation": "Horn curvature, saddle-patch pelage, and rocky cliff habitat align with verified Nilgiri Tahr reference specimens. Sighting elevation and GPS coordinates match known Mukurthi herd corridors.",
            "closest_known_match": "Nilgiritragus hylocrius",
            "closest_known_score": 0.97,
            "noise_check_label": None,
            "signal_rms": None,
            "bandpass_ratio": None,
            "peak_freq_hz": None,
            "snr_db": None,
            "duration_sec": None,
            "sample_rate": None,
            "latitude": 11.2750,
            "longitude": 76.5120,
            "location_name": "Mukurthi Ridge",
            "elevation_m": 2100,
            "embedding_json": None,
            "cluster_id": None,
            "is_unknown": 0,
            "created_at": "2026-12-21T09:30:00+05:30",
        },
        {
            "scan_code": "SCAN-2026-1220-03",
            "modality": "Image",
            "filename": "pykara_trail_orchid.png",
            "media_url": "/images/shola_orchid.png",
            "spectrogram_url": None,
            "predicted_species": "Calanthe sylvatica",
            "common_name": "Calanthe sylvatica (Uncertain)",
            "scientific_name": "Calanthe sylvatica",
            "origin": "Origin: Native • Nilgiri Hills",
            "taxonomy": "Plantae • Orchidaceae",
            "habitat": "Montane Wet Forest (1,900m)",
            "status": "Ambiguous",
            "confidence": 0.61,
            "raw_cosine_similarity": 0.61,
            "plausibility_score": 0.84,
            "explanation": "Low-light canopy shadow obscures the labellum margin required to conclusively separate C. sylvatica from closely related regional terrestrial orchids. Capturing a bright macro shot of the pollinia will resolve ambiguity.",
            "closest_known_match": "Calanthe sylvatica",
            "closest_known_score": 0.61,
            "noise_check_label": None,
            "signal_rms": None,
            "bandpass_ratio": None,
            "peak_freq_hz": None,
            "snr_db": None,
            "duration_sec": None,
            "sample_rate": None,
            "latitude": 11.4565,
            "longitude": 76.6120,
            "location_name": "Pykara Trail",
            "elevation_m": 1900,
            "embedding_json": None,
            "cluster_id": None,
            "is_unknown": 0,
            "created_at": "2026-12-20T11:45:00+05:30",
        },
    ]

    cols = list(seeded_scans[0].keys())
    placeholders = ", ".join("?" for _ in cols)
    sql = f"INSERT INTO scans ({', '.join(cols)}) VALUES ({placeholders})"
    for row in seeded_scans:
        cur.execute(sql, [row[c] for c in cols])

    # Link seeded reports
    doddabetta_scan_id = cur.execute(
        "SELECT id FROM scans WHERE scan_code = 'SCAN-2026-1223-09'"
    ).fetchone()[0]
    avalanche_scan_id = cur.execute(
        "SELECT id FROM scans WHERE scan_code = 'SCAN-2026-1223-01'"
    ).fetchone()[0]
    pykara_scan_id = cur.execute(
        "SELECT id FROM scans WHERE scan_code = 'SCAN-2026-1220-05'"
    ).fetchone()[0]

    now_iso = datetime.now(timezone.utc).isoformat()
    reports = [
        (
            "#AF-2026-089",
            doddabetta_scan_id,
            3,
            "Cluster #3 Bush Frog",
            "Submitted with 3 dorsal frames and 4.2 kHz call recording from Doddabetta Peak.",
            "Under Taxonomic Review",
            "mystery",
            "Assigned: Dr. K. Menon",
            now_iso,
            "Updated 2h ago",
        ),
        (
            "#AF-2026-074",
            avalanche_scan_id,
            1,
            "Cluster #1 Nocturnal Call",
            "Four overlapping audio detections triggered an acoustic transect survey at Avalanche Reserve.",
            "Field Team Dispatched",
            "success",
            "Survey Unit 04",
            now_iso,
            "Updated 1d ago",
        ),
        (
            "#AF-2026-061",
            pykara_scan_id,
            2,
            "Cluster #2 Pykara Orchid",
            "Botanical herbarium requested close-up pollinia photography during next bloom window.",
            "Voucher Requested",
            "warning",
            "BSI Southern Circle",
            now_iso,
            "Updated 3d ago",
        ),
    ]
    cur.executemany(
        """
        INSERT INTO reports
            (report_code, scan_id, cluster_id, title, summary, status, status_tone, assigned_to, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """,
        reports,
    )


def row_to_dict(row: sqlite3.Row, include_embedding: bool = False) -> Dict[str, Any]:
    d = dict(row)
    if not include_embedding:
        d.pop("embedding_json", None)
    elif d.get("embedding_json"):
        d["embedding"] = json.loads(d["embedding_json"])
    return d


def next_scan_code(conn: sqlite3.Connection) -> str:
    date_part = datetime.now().strftime("%Y-%m%d")
    count = conn.execute("SELECT COUNT(*) FROM scans").fetchone()[0] + 1
    return f"SCAN-{date_part}-{count:02d}"


def next_report_code(conn: sqlite3.Connection) -> str:
    year = datetime.now().strftime("%Y")
    count = conn.execute("SELECT COUNT(*) FROM reports").fetchone()[0] + 90
    return f"#AF-{year}-{count:03d}"


def insert_scan(data: Dict[str, Any]) -> Dict[str, Any]:
    conn = get_connection()
    cur = conn.cursor()
    if "scan_code" not in data or not data["scan_code"]:
        data["scan_code"] = next_scan_code(conn)
    if "created_at" not in data or not data["created_at"]:
        data["created_at"] = datetime.now(timezone.utc).astimezone().isoformat()

    cols = list(data.keys())
    placeholders = ", ".join("?" for _ in cols)
    cur.execute(
        f"INSERT INTO scans ({', '.join(cols)}) VALUES ({placeholders})",
        [data[c] for c in cols],
    )
    scan_id = cur.lastrowid
    conn.commit()
    row = cur.execute("SELECT * FROM scans WHERE id = ?", (scan_id,)).fetchone()
    conn.close()
    return row_to_dict(row)


def get_all_scans() -> List[Dict[str, Any]]:
    conn = get_connection()
    rows = conn.execute("SELECT * FROM scans ORDER BY id DESC").fetchall()
    conn.close()
    return [row_to_dict(r) for r in rows]


def get_all_reports() -> List[Dict[str, Any]]:
    conn = get_connection()
    rows = conn.execute("SELECT * FROM reports ORDER BY id DESC").fetchall()
    conn.close()
    return [dict(r) for r in rows]


def insert_report(
    scan_id: Optional[int],
    cluster_id: Optional[int],
    title: str,
    summary: str,
    assigned_to: str = "Nilgiri Review Board",
) -> Dict[str, Any]:
    conn = get_connection()
    cur = conn.cursor()
    report_code = next_report_code(conn)
    now_iso = datetime.now(timezone.utc).astimezone().isoformat()
    cur.execute(
        """
        INSERT INTO reports
            (report_code, scan_id, cluster_id, title, summary, status, status_tone, assigned_to, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """,
        (
            report_code,
            scan_id,
            cluster_id,
            title,
            summary,
            "Under Taxonomic Review",
            "mystery",
            assigned_to,
            now_iso,
            "Just now",
        ),
    )
    report_id = cur.lastrowid
    conn.commit()
    row = cur.execute("SELECT * FROM reports WHERE id = ?", (report_id,)).fetchone()
    conn.close()
    return dict(row)


# ---------------------------------------------------------------------------
# User Authentication Helpers (stdlib hashlib.pbkdf2_hmac + random salt)
# ---------------------------------------------------------------------------
_PBKDF2_ITERATIONS = 100_000


def hash_password(password: str) -> str:
    salt = secrets.token_hex(16)
    digest = hashlib.pbkdf2_hmac(
        "sha256",
        password.encode("utf-8"),
        salt.encode("utf-8"),
        _PBKDF2_ITERATIONS,
    ).hex()
    return f"{salt}${digest}"


def verify_password(password: str, stored_hash: str) -> bool:
    if not stored_hash or "$" not in stored_hash:
        return False
    salt, expected_hex = stored_hash.split("$", 1)
    computed_hex = hashlib.pbkdf2_hmac(
        "sha256",
        password.encode("utf-8"),
        salt.encode("utf-8"),
        _PBKDF2_ITERATIONS,
    ).hex()
    return hmac.compare_digest(computed_hex, expected_hex)


def _safe_user_dict(row: sqlite3.Row) -> Dict[str, Any]:
    return {
        "id": row["id"],
        "full_name": row["full_name"],
        "email": row["email"],
        "created_at": row["created_at"],
    }


def create_user(full_name: str, email: str, password: str) -> Dict[str, Any]:
    norm_email = email.strip().lower()
    clean_name = full_name.strip()
    pw_hash = hash_password(password)
    now_iso = datetime.now(timezone.utc).astimezone().isoformat()

    conn = get_connection()
    cur = conn.cursor()
    try:
        cur.execute(
            """
            INSERT INTO users (full_name, email, password_hash, created_at)
            VALUES (?, ?, ?, ?)
            """,
            (clean_name, norm_email, pw_hash, now_iso),
        )
        user_id = cur.lastrowid
        conn.commit()
    except sqlite3.IntegrityError as exc:
        conn.close()
        raise ValueError("An account with this email already exists.") from exc

    row = cur.execute("SELECT * FROM users WHERE id = ?", (user_id,)).fetchone()
    conn.close()
    return _safe_user_dict(row)


def authenticate_user(email: str, password: str) -> Optional[Dict[str, Any]]:
    norm_email = email.strip().lower()
    conn = get_connection()
    row = conn.execute("SELECT * FROM users WHERE email = ?", (norm_email,)).fetchone()
    conn.close()
    if row is None:
        return None
    if not verify_password(password, row["password_hash"]):
        return None
    return _safe_user_dict(row)
