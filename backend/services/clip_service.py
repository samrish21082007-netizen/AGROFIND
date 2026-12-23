"""Lightweight Gemini Vision species prediction service (no local PyTorch/CLIP)."""

from __future__ import annotations

import hashlib
import json
import logging
import math
import os
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

from PIL import Image

logger = logging.getLogger("agrofind.clip")

BASE_DIR = Path(__file__).resolve().parent.parent
GEMINI_MODEL = os.getenv("GEMINI_MODEL", "gemini-3.5-flash-lite")
MODEL_NAME = f"gemini-vision ({GEMINI_MODEL})"

KNOWN_THRESHOLD = 0.85
AMBIGUOUS_THRESHOLD = 0.78

REFERENCE_SPECIES: List[Dict[str, Any]] = [
    {
        "key": "nilgiri_tahr",
        "common_name": "Nilgiri Tahr",
        "scientific_name": "Nilgiritragus hylocrius",
        "origin": "Origin: Native Endemic • Western Ghats",
        "taxonomy": "Mammalia • Bovidae",
        "habitat": "Montane Grasslands (2,100m)",
    },
    {
        "key": "malabar_whistling_thrush",
        "common_name": "Malabar Whistling Thrush",
        "scientific_name": "Myophonus horsfieldii",
        "origin": "Origin: Endemic • Western Ghats",
        "taxonomy": "Aves • Muscicapidae",
        "habitat": "Shola Stream Canopy (1,850m)",
    },
    {
        "key": "nilgiri_langur",
        "common_name": "Nilgiri Langur",
        "scientific_name": "Semnopithecus johnii",
        "origin": "Origin: Endemic • Western Ghats",
        "taxonomy": "Mammalia • Cercopithecidae",
        "habitat": "Evergreen Shola Forest (1,600m)",
    },
    {
        "key": "shola_orchid",
        "common_name": "Calanthe sylvatica",
        "scientific_name": "Calanthe sylvatica",
        "origin": "Origin: Native • Nilgiri Hills",
        "taxonomy": "Plantae • Orchidaceae",
        "habitat": "Mossy Forest Floor (1,920m)",
    },
    {
        "key": "indian_giant_squirrel",
        "common_name": "Malabar Giant Squirrel",
        "scientific_name": "Ratufa indica",
        "origin": "Origin: Endemic • Peninsular India",
        "taxonomy": "Mammalia • Sciuridae",
        "habitat": "Upper Evergreen Canopy (1,200m)",
    },
    {
        "key": "lion_tailed_macaque",
        "common_name": "Lion-tailed Macaque",
        "scientific_name": "Macaca silenus",
        "origin": "Origin: Endemic • Western Ghats",
        "taxonomy": "Mammalia • Cercopithecidae",
        "habitat": "Dense Rainforest Canopy (1,400m)",
    },
    {
        "key": "great_hornbill",
        "common_name": "Great Hornbill",
        "scientific_name": "Buceros bicornis",
        "origin": "Origin: Native • Western Ghats",
        "taxonomy": "Aves • Bucerotidae",
        "habitat": "Tall Moist Deciduous Forest (1,100m)",
    },
]


def _clamp(val: float, lo: float = 0.0, hi: float = 1.0) -> float:
    return max(lo, min(hi, float(val)))


def _build_lightweight_embedding(label: str, taxonomy: str, dim: int = 512) -> List[float]:
    """Build a deterministic unit-normalized 512-d vector from species tokens for DBSCAN."""
    vec = [0.0] * dim
    tokens = f"{label} {taxonomy}".lower().replace("•", " ").split()
    if not tokens:
        tokens = ["unknown"]
    for tok in tokens:
        digest = hashlib.sha256(tok.encode("utf-8")).digest()
        for i in range(0, len(digest), 2):
            idx = ((digest[i] << 8) | digest[i + 1]) % dim
            sign = 1.0 if (digest[i] & 1) == 0 else -1.0
            vec[idx] += sign * (1.0 + (digest[(i + 1) % len(digest)] / 255.0))
    norm = math.sqrt(sum(v * v for v in vec)) or 1.0
    return [round(v / norm, 6) for v in vec]


def _parse_json_response(text: str) -> Dict[str, Any]:
    raw = (text or "").strip()
    if raw.startswith("```"):
        parts = raw.split("```")
        if len(parts) >= 2:
            raw = parts[1].strip()
            if raw.lower().startswith("json"):
                raw = raw[4:].strip()
    return json.loads(raw)


def _match_catalog(common_name: str, scientific_name: str) -> Optional[Dict[str, Any]]:
    cn = (common_name or "").strip().lower()
    sn = (scientific_name or "").strip().lower()
    for spec in REFERENCE_SPECIES:
        if spec["common_name"].lower() in cn or cn in spec["common_name"].lower():
            return spec
        if spec["scientific_name"].lower() in sn or sn in spec["scientific_name"].lower():
            return spec
    return None


def _identify_with_gemini_vision(image_path: Path) -> Dict[str, Any]:
    """Use Gemini Vision API to identify species without loading local CLIP/torch models."""
    api_key = os.getenv("GEMINI_API_KEY", "").strip()
    if not api_key or api_key == "your_gemini_api_key_here":
        raise RuntimeError(
            "GEMINI_API_KEY is not configured. Add your Gemini API key in backend/.env "
            "or Render Environment Variables."
        )

    from google import genai

    client = genai.Client(api_key=api_key)
    with Image.open(image_path) as img:
        rgb_img = img.convert("RGB")
        # Keep memory footprint small on 512 MB free-tier containers
        rgb_img.thumbnail((1024, 1024))
        prompt = (
            "You are an expert wildlife biologist and taxonomist working in the Nilgiri Biosphere / Western Ghats. "
            "Identify the species (animal, bird, amphibian, reptile, insect, or plant) in this image. "
            "Also compare it conceptually against this 7-species core catalog: "
            "Nilgiri Tahr, Malabar Whistling Thrush, Nilgiri Langur, Calanthe sylvatica, "
            "Malabar Giant Squirrel, Lion-tailed Macaque, Great Hornbill. "
            "Respond ONLY with a valid JSON object (no markdown, no backticks) with these exact keys:\n"
            "{\n"
            '  "common_name": "Exact common name",\n'
            '  "scientific_name": "Genus species",\n'
            '  "taxonomy": "Class • Family",\n'
            '  "origin": "Origin: Native / Endemic / Introduced • Region",\n'
            '  "habitat": "Typical habitat description",\n'
            '  "confidence": 0.90,\n'
            '  "plausibility_score": 0.92,\n'
            '  "status": "Known" or "Ambiguous" or "Unknown Candidate",\n'
            '  "closest_catalog_match": "Scientific name from the 7-species catalog or closest relative",\n'
            '  "closest_catalog_score": 0.48,\n'
            '  "explanation": "Concise 2-sentence visual identification explainability."\n'
            "}"
        )
        response = client.models.generate_content(
            model=GEMINI_MODEL,
            contents=[rgb_img, prompt],
        )

    return _parse_json_response(getattr(response, "text", "") or "")


class GeminiSpeciesService:
    """Lightweight cloud-based species identifier using Google Gemini Vision."""

    def predict(self, image_path: Path) -> Tuple[Dict[str, Any], List[float]]:
        vision = _identify_with_gemini_vision(image_path)

        common_name = str(vision.get("common_name") or "Unclassified Species Candidate").strip()
        scientific_name = str(vision.get("scientific_name") or common_name).strip()
        taxonomy = str(vision.get("taxonomy") or "Unclassified Taxon").strip()
        origin = str(vision.get("origin") or "Origin: Wildlife Record").strip()
        habitat = str(vision.get("habitat") or "Montane Shola / Highland Corridor").strip()
        conf = _clamp(float(vision.get("confidence", 0.72)))
        plausibility = _clamp(float(vision.get("plausibility_score", 0.88)))
        explanation = str(
            vision.get("explanation")
            or f"Identified visually as {common_name} ({scientific_name}) using Gemini Vision."
        ).strip()

        matched_catalog = _match_catalog(common_name, scientific_name)
        raw_status = str(vision.get("status") or "").strip()

        if matched_catalog and conf >= KNOWN_THRESHOLD:
            status = "Known"
            is_unknown = 0
            predicted_species = common_name
            closest_known_match = matched_catalog["scientific_name"]
            closest_known_score = round(conf, 4)
        elif raw_status in {"Known", "Ambiguous", "Unknown Candidate"}:
            status = raw_status
            is_unknown = 1 if status == "Unknown Candidate" else 0
            predicted_species = (
                f"{common_name} (Outside 7-Species Catalog)"
                if (is_unknown == 1 and not matched_catalog)
                else common_name
            )
            closest_known_match = str(
                vision.get("closest_catalog_match")
                or (matched_catalog["scientific_name"] if matched_catalog else scientific_name)
            )
            closest_known_score = round(
                _clamp(float(vision.get("closest_catalog_score", conf if matched_catalog else min(conf, 0.52)))),
                4,
            )
        elif conf >= KNOWN_THRESHOLD:
            status = "Known"
            is_unknown = 0
            predicted_species = common_name
            closest_known_match = scientific_name
            closest_known_score = round(conf, 4)
        elif conf >= AMBIGUOUS_THRESHOLD:
            status = "Ambiguous"
            is_unknown = 0
            predicted_species = f"{common_name} (Uncertain)"
            closest_known_match = scientific_name
            closest_known_score = round(conf, 4)
        else:
            status = "Unknown Candidate"
            is_unknown = 1
            predicted_species = f"{common_name} (Outside 7-Species Catalog)"
            closest_known_match = str(vision.get("closest_catalog_match") or scientific_name)
            closest_known_score = round(conf, 4)

        top_matches = [
            {
                "common_name": common_name,
                "scientific_name": scientific_name,
                "cosine_similarity": round(conf, 4),
                "reference_type": "gemini-vision",
            }
        ]
        if matched_catalog and matched_catalog["scientific_name"].lower() != scientific_name.lower():
            top_matches.append(
                {
                    "common_name": matched_catalog["common_name"],
                    "scientific_name": matched_catalog["scientific_name"],
                    "cosine_similarity": round(closest_known_score, 4),
                    "reference_type": "catalog",
                }
            )
        else:
            fallback_ref = next(
                (s for s in REFERENCE_SPECIES if s["scientific_name"].lower() != scientific_name.lower()),
                REFERENCE_SPECIES[0],
            )
            top_matches.append(
                {
                    "common_name": fallback_ref["common_name"],
                    "scientific_name": fallback_ref["scientific_name"],
                    "cosine_similarity": round(min(0.49, closest_known_score * 0.6), 4),
                    "reference_type": "catalog",
                }
            )

        embedding = _build_lightweight_embedding(scientific_name or common_name, taxonomy)

        result = {
            "predicted_species": predicted_species,
            "common_name": common_name,
            "scientific_name": scientific_name,
            "origin": origin,
            "taxonomy": taxonomy,
            "habitat": habitat,
            "status": status,
            "confidence": round(conf, 4),
            "raw_cosine_similarity": round(closest_known_score if matched_catalog else conf, 4),
            "plausibility_score": round(plausibility, 2),
            "explanation": explanation,
            "closest_known_match": closest_known_match,
            "closest_known_score": round(closest_known_score, 4),
            "top_matches": top_matches,
            "is_unknown": is_unknown,
            "model": MODEL_NAME,
            "thresholds": {
                "known_min": KNOWN_THRESHOLD,
                "ambiguous_min": AMBIGUOUS_THRESHOLD,
            },
        }
        return result, embedding


clip_service = GeminiSpeciesService()
