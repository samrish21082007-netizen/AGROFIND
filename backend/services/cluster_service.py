"""DBSCAN clustering service for stored unknown species embeddings."""

from __future__ import annotations

import json
import logging
from collections import Counter, defaultdict
from typing import Any, Dict, List

import numpy as np
from sklearn.cluster import DBSCAN

from database import get_connection, row_to_dict

logger = logging.getLogger("agrofind.clusters")

CLUSTER_COLORS = [
    ("primary", "#10B981"),
    ("mystery", "#A855F7"),
    ("warning", "#F59E0B"),
    ("danger", "#EF4444"),
]


def _normalize_dim(vectors: List[List[float]]) -> np.ndarray:
    """Pad vectors to common max length and L2-normalize each row for cosine DBSCAN."""
    max_len = max(len(v) for v in vectors)
    mat = np.zeros((len(vectors), max_len), dtype=np.float32)
    for idx, v in enumerate(vectors):
        arr = np.array(v, dtype=np.float32)
        mat[idx, : arr.shape[0]] = arr
    norms = np.linalg.norm(mat, axis=1, keepdims=True)
    norms = np.where(norms == 0, 1.0, norms)
    return mat / norms


def _priority_for_count(count: int) -> str:
    if count >= 4:
        return "High Priority"
    if count == 3:
        return "Field Review"
    return "Investigate"


def _badge_tone_for_priority(priority: str) -> str:
    if priority == "High Priority":
        return "danger"
    if priority == "Field Review":
        return "warning"
    return "mystery"


def run_dbscan_clusters(eps: float = 0.35, min_samples: int = 2) -> Dict[str, Any]:
    """Load unknown embeddings from SQLite, run DBSCAN, persist cluster IDs, return summary."""
    conn = get_connection()
    rows = conn.execute(
        "SELECT * FROM scans WHERE is_unknown = 1 AND embedding_json IS NOT NULL ORDER BY id ASC"
    ).fetchall()

    if not rows:
        conn.close()
        return {
            "clusters": [],
            "outliers": [],
            "total_clusters": 0,
            "total_sightings": 0,
            "algorithm": "DBSCAN (scikit-learn)",
            "params": {"eps": eps, "min_samples": min_samples, "metric": "cosine"},
        }

    scans: List[Dict[str, Any]] = []
    vectors: List[List[float]] = []

    for r in rows:
        try:
            emb = json.loads(r["embedding_json"])
            if not isinstance(emb, list) or len(emb) == 0:
                continue
            scans.append(row_to_dict(r, include_embedding=False))
            vectors.append(emb)
        except Exception:
            continue

    if not vectors:
        conn.close()
        return {
            "clusters": [],
            "outliers": [],
            "total_clusters": 0,
            "total_sightings": 0,
            "algorithm": "DBSCAN (scikit-learn)",
            "params": {"eps": eps, "min_samples": min_samples, "metric": "cosine"},
        }

    X = _normalize_dim(vectors)
    clustering = DBSCAN(eps=eps, min_samples=min_samples, metric="cosine")
    labels = clustering.fit_predict(X)

    # Remap labels 0..K-1 to 1..K for clean human-friendly "Cluster #1", etc.
    grouped: Dict[int, List[Dict[str, Any]]] = defaultdict(list)
    outliers: List[Dict[str, Any]] = []

    cur = conn.cursor()
    for scan, raw_label in zip(scans, labels.tolist()):
        if raw_label == -1:
            scan["cluster_id"] = None
            outliers.append(scan)
            cur.execute("UPDATE scans SET cluster_id = NULL WHERE id = ?", (scan["id"],))
        else:
            cluster_num = int(raw_label) + 1
            scan["cluster_id"] = cluster_num
            grouped[cluster_num].append(scan)
            cur.execute("UPDATE scans SET cluster_id = ? WHERE id = ?", (cluster_num, scan["id"]))

    conn.commit()
    conn.close()

    clusters_out: List[Dict[str, Any]] = []
    for idx, cluster_num in enumerate(sorted(grouped.keys())):
        members = grouped[cluster_num]
        lats = [float(m["latitude"]) for m in members if m.get("latitude") is not None]
        lons = [float(m["longitude"]) for m in members if m.get("longitude") is not None]
        centroid_lat = round(sum(lats) / len(lats), 5) if lats else 11.4102
        centroid_lon = round(sum(lons) / len(lons), 5) if lons else 76.6950

        mod_counts = Counter(m.get("modality", "Image") for m in members)
        if len(mod_counts) > 1:
            modality_label = "hybrid"
        else:
            modality_label = next(iter(mod_counts.keys()), "Image").lower()

        locations = Counter(m.get("location_name") or "Nilgiri Reserve" for m in members)
        primary_location = locations.most_common(1)[0][0]
        count = len(members)
        priority = _priority_for_count(count)
        color_token, hex_color = CLUSTER_COLORS[idx % len(CLUSTER_COLORS)]

        avg_conf = round(
            sum(float(m.get("confidence", 0.0)) for m in members) / max(1, count), 3
        )
        lead = members[0]
        summary = lead.get("explanation") or (
            f"Grouped {count} unclassified {modality_label} sightings near {primary_location}."
        )

        # Keep concise points list for map pin rendering
        points = [
            {
                "id": m["id"],
                "scan_code": m["scan_code"],
                "latitude": m.get("latitude") if m.get("latitude") is not None else centroid_lat,
                "longitude": m.get("longitude") if m.get("longitude") is not None else centroid_lon,
                "modality": m.get("modality"),
                "confidence": m.get("confidence"),
                "location_name": m.get("location_name"),
                "predicted_species": m.get("predicted_species"),
                "media_url": m.get("media_url"),
                "created_at": m.get("created_at"),
            }
            for m in members
        ]

        clusters_out.append(
            {
                "cluster_id": cluster_num,
                "name": f"Cluster #{cluster_num}",
                "location_name": primary_location,
                "priority": priority,
                "priority_tone": _badge_tone_for_priority(priority),
                "color_token": color_token,
                "hex_color": hex_color,
                "count": count,
                "modality_label": modality_label,
                "avg_confidence": avg_conf,
                "centroid": {
                    "latitude": centroid_lat,
                    "longitude": centroid_lon,
                },
                "summary": summary,
                "short_description": lead.get("common_name") or lead.get("predicted_species"),
                "points": points,
            }
        )

    # Sort by priority count descending
    clusters_out.sort(key=lambda c: (-c["count"], c["cluster_id"]))

    return {
        "clusters": clusters_out,
        "outliers": outliers,
        "total_clusters": len(clusters_out),
        "total_sightings": sum(c["count"] for c in clusters_out),
        "total_unknown_records": len(scans),
        "algorithm": "DBSCAN (scikit-learn)",
        "params": {"eps": eps, "min_samples": min_samples, "metric": "cosine"},
    }
