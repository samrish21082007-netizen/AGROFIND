"""Pretrained CLIP + Gemini Vision (gemini-3.5-flash-lite) species prediction service."""

from __future__ import annotations

import json
import logging
import os
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

import numpy as np
from PIL import Image

logger = logging.getLogger("agrofind.clip")

BASE_DIR = Path(__file__).resolve().parent.parent
REF_DIR = BASE_DIR / "reference_images"
MODEL_NAME = "openai/clip-vit-base-patch32"
GEMINI_MODEL = "gemini-3.5-flash-lite"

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
        "plausibility_score": 0.98,
        "image_file": "nilgiri_tahr.png",
        "prompt": "a wildlife photograph of a Nilgiri Tahr mountain goat standing on rocky highland grass cliffs in misty hills",
    },
    {
        "key": "malabar_whistling_thrush",
        "common_name": "Malabar Whistling Thrush",
        "scientific_name": "Myophonus horsfieldii",
        "origin": "Origin: Endemic • Western Ghats",
        "taxonomy": "Aves • Muscicapidae",
        "habitat": "Shola Stream Canopy (1,850m)",
        "plausibility_score": 0.96,
        "image_file": "malabar_whistling_thrush.png",
        "prompt": "a photograph of a deep blue Malabar Whistling Thrush bird perched on a mossy branch in a dark wet forest",
    },
    {
        "key": "nilgiri_langur",
        "common_name": "Nilgiri Langur",
        "scientific_name": "Semnopithecus johnii",
        "origin": "Origin: Endemic • Western Ghats",
        "taxonomy": "Mammalia • Cercopithecidae",
        "habitat": "Evergreen Shola Forest (1,600m)",
        "plausibility_score": 0.95,
        "image_file": "nilgiri_langur.png",
        "prompt": "a photograph of a Nilgiri Langur monkey with glossy black fur and a golden brown head in forest canopy trees",
    },
    {
        "key": "shola_orchid",
        "common_name": "Calanthe sylvatica",
        "scientific_name": "Calanthe sylvatica",
        "origin": "Origin: Native • Nilgiri Hills",
        "taxonomy": "Plantae • Orchidaceae",
        "habitat": "Mossy Forest Floor (1,920m)",
        "plausibility_score": 0.89,
        "image_file": "shola_orchid.png",
        "prompt": "a macro photograph of a white and green wild terrestrial orchid blooming on a mossy dark forest floor",
    },
    {
        "key": "indian_giant_squirrel",
        "common_name": "Malabar Giant Squirrel",
        "scientific_name": "Ratufa indica",
        "origin": "Origin: Endemic • Peninsular India",
        "taxonomy": "Mammalia • Sciuridae",
        "habitat": "Upper Evergreen Canopy (1,200m)",
        "plausibility_score": 0.88,
        "image_file": None,
        "prompt": "a wildlife photograph of a large reddish brown and cream Malabar giant squirrel climbing a tall forest tree",
    },
    {
        "key": "lion_tailed_macaque",
        "common_name": "Lion-tailed Macaque",
        "scientific_name": "Macaca silenus",
        "origin": "Origin: Endemic • Western Ghats",
        "taxonomy": "Mammalia • Cercopithecidae",
        "habitat": "Dense Rainforest Canopy (1,400m)",
        "plausibility_score": 0.87,
        "image_file": None,
        "prompt": "a photograph of a black lion-tailed macaque monkey with a silver-white mane framing its face",
    },
    {
        "key": "great_hornbill",
        "common_name": "Great Hornbill",
        "scientific_name": "Buceros bicornis",
        "origin": "Origin: Native • Western Ghats",
        "taxonomy": "Aves • Bucerotidae",
        "habitat": "Tall Moist Deciduous Forest (1,100m)",
        "plausibility_score": 0.86,
        "image_file": None,
        "prompt": "a photograph of a large black and white Great Hornbill bird with a bright yellow curved casque beak",
    },
]


def _identify_with_gemini_vision(image_path: Path) -> Optional[Dict[str, Any]]:
    """Use Gemini Vision to accurately identify ANY species in the uploaded image."""
    api_key = os.getenv("GEMINI_API_KEY")
    if not api_key:
        logger.warning("GEMINI_API_KEY not found; skipping Gemini Vision fallback.")
        return None

    try:
        from google import genai

        client = genai.Client(api_key=api_key)
        with Image.open(image_path) as img:
            rgb_img = img.convert("RGB")
            prompt = (
                "You are an expert wildlife biologist and taxonomist. "
                "Identify the exact species (animal, bird, amphibian, reptile, insect, or plant) in this image. "
                "Respond ONLY with a valid JSON object (no markdown, no backticks) with these exact keys:\n"
                "{\n"
                '  "common_name": "Exact common name",\n'
                '  "scientific_name": "Genus species",\n'
                '  "taxonomy": "Class • Family",\n'
                '  "origin": "Origin: Native / Endemic / Introduced • Region",\n'
                '  "habitat": "Typical habitat description",\n'
                '  "confidence": 0.90,\n'
                '  "plausibility_score": 0.92,\n'
                '  "is_cataloged_common": true,\n'
                '  "explanation": "Concise 2-sentence visual identification explainability."\n'
                "}"
            )
            response = client.models.generate_content(
                model=GEMINI_MODEL,
                contents=[rgb_img, prompt],
            )
        raw = (response.text or "").strip()
        if raw.startswith("```"):
            raw = raw.split("```")[1]
            if raw.startswith("json"):
                raw = raw[4:]
            raw = raw.strip()
        return json.loads(raw)
    except Exception as exc:
        logger.warning("Gemini Vision identification failed: %s", exc)
        return None


class ClipSpeciesService:
    """Lazy-loading CLIP image encoder with Gemini Vision dynamic species identification."""

    def __init__(self) -> None:
        self._model = None
        self._processor = None
        self._device = "cpu"
        self._ref_matrix: Optional[np.ndarray] = None
        self._ref_meta: List[Dict[str, Any]] = []
        self._load_error: Optional[str] = None

    def _ensure_loaded(self) -> None:
        if self._model is not None and self._ref_matrix is not None:
            return
        if self._load_error is not None:
            raise RuntimeError(self._load_error)

        try:
            import torch
            from transformers import CLIPModel, CLIPProcessor

            logger.info("Loading pretrained CLIP model: %s ...", MODEL_NAME)
            self._device = "cuda" if torch.cuda.is_available() else "cpu"
            self._processor = CLIPProcessor.from_pretrained(MODEL_NAME)
            self._model = CLIPModel.from_pretrained(MODEL_NAME).to(self._device)
            self._model.eval()
            self._build_reference_embeddings()
            logger.info("CLIP ready on %s with %d reference embeddings.", self._device, len(self._ref_meta))
        except Exception as exc:
            self._load_error = f"Failed to load CLIP model ({MODEL_NAME}): {exc}"
            logger.exception(self._load_error)
            raise RuntimeError(self._load_error) from exc

    @staticmethod
    def _l2_normalize(vec: np.ndarray) -> np.ndarray:
        norm = np.linalg.norm(vec, axis=-1, keepdims=True)
        norm = np.where(norm == 0, 1.0, norm)
        return vec / norm

    def _encode_image(self, image: Image.Image) -> np.ndarray:
        import torch

        inputs = self._processor(images=image.convert("RGB"), return_tensors="pt").to(self._device)
        with torch.no_grad():
            feats = self._model.get_image_features(**inputs)
        if not hasattr(feats, "detach"):
            feats = getattr(feats, "pooler_output", feats[0])
        arr = feats.detach().cpu().numpy().astype(np.float32)
        return self._l2_normalize(arr)[0]

    def _encode_text(self, text: str) -> np.ndarray:
        import torch

        inputs = self._processor(text=[text], return_tensors="pt", padding=True, truncation=True).to(self._device)
        with torch.no_grad():
            feats = self._model.get_text_features(**inputs)
        if not hasattr(feats, "detach"):
            feats = getattr(feats, "pooler_output", feats[0])
        arr = feats.detach().cpu().numpy().astype(np.float32)
        return self._l2_normalize(arr)[0]

    def _build_reference_embeddings(self) -> None:
        vectors: List[np.ndarray] = []
        meta: List[Dict[str, Any]] = []
        for spec in REFERENCE_SPECIES:
            img_name = spec.get("image_file")
            img_path = REF_DIR / img_name if img_name else None
            if img_path and img_path.exists():
                with Image.open(img_path) as im:
                    emb = self._encode_image(im)
                ref_type = "image"
            else:
                emb = self._encode_text(spec["prompt"])
                ref_type = "text"
            vectors.append(emb)
            meta.append({**spec, "ref_type": ref_type})
        self._ref_matrix = np.vstack(vectors).astype(np.float32)
        self._ref_meta = meta

    def predict(self, image_path: Path) -> Tuple[Dict[str, Any], List[float]]:
        """Encode image with CLIP for clustering, and identify any species with Gemini Vision."""
        self._ensure_loaded()

        with Image.open(image_path) as im:
            query_emb = self._encode_image(im)

        similarities = self._ref_matrix @ query_emb
        best_idx = int(np.argmax(similarities))
        best_score = float(np.clip(similarities[best_idx], -1.0, 1.0))
        best_spec = self._ref_meta[best_idx]

        order = np.argsort(similarities)[::-1][:3]
        top_matches = [
            {
                "common_name": self._ref_meta[i]["common_name"],
                "scientific_name": self._ref_meta[i]["scientific_name"],
                "cosine_similarity": round(float(similarities[i]), 4),
                "reference_type": self._ref_meta[i]["ref_type"],
            }
            for i in order
        ]

        # Run Gemini Vision so ANY animal/plant photo is accurately named
        vision = _identify_with_gemini_vision(image_path)

        if vision and vision.get("common_name"):
            common_name = str(vision["common_name"])
            scientific_name = str(vision.get("scientific_name", common_name))
            taxonomy = str(vision.get("taxonomy", best_spec["taxonomy"]))
            origin = str(vision.get("origin", "Origin: Wildlife Record"))
            habitat = str(vision.get("habitat", best_spec["habitat"]))
            conf = float(np.clip(float(vision.get("confidence", 0.88)), 0.0, 1.0))
            plausibility = float(np.clip(float(vision.get("plausibility_score", 0.90)), 0.0, 1.0))
            explanation = str(vision.get("explanation", ""))
            is_in_catalog = best_score >= KNOWN_THRESHOLD
            if is_in_catalog:
                status = "Known"
                is_unknown = 0
                predicted_species = common_name
            else:
                status = "Unknown Candidate"
                is_unknown = 1
                predicted_species = f"{common_name} (Outside 7-Species Catalog)"
        elif best_score >= KNOWN_THRESHOLD:
            status = "Known"
            predicted_species = best_spec["common_name"]
            common_name = best_spec["common_name"]
            scientific_name = best_spec["scientific_name"]
            origin = best_spec["origin"]
            taxonomy = best_spec["taxonomy"]
            habitat = best_spec["habitat"]
            conf = round(max(0.0, best_score), 4)
            plausibility = best_spec["plausibility_score"]
            explanation = f"Matched {best_spec['common_name']} in reference catalog (CLIP cosine {best_score:.2f})."
            is_unknown = 0
        else:
            status = "Unknown Candidate"
            predicted_species = "Unclassified Species Candidate"
            common_name = "Potential Novel Specimen"
            scientific_name = "Species sp. nov. (Candidate)"
            origin = "Origin: Endemic Candidate • Western Ghats (Nilgiris)"
            taxonomy = f"Closest Group: {best_spec['taxonomy']}"
            habitat = "Montane Shola / Highland Corridor"
            conf = round(max(0.0, best_score), 4)
            plausibility = 0.88
            explanation = (
                f"CLIP embedding diverges from the 7 cataloged reference species "
                f"(best cosine {best_score:.2f} to {best_spec['common_name']}). "
                "Saved to SQLite for DBSCAN spatial clustering."
            )
            is_unknown = 1

        result = {
            "predicted_species": predicted_species,
            "common_name": common_name,
            "scientific_name": scientific_name,
            "origin": origin,
            "taxonomy": taxonomy,
            "habitat": habitat,
            "status": status,
            "confidence": round(conf, 4),
            "raw_cosine_similarity": round(best_score, 4),
            "plausibility_score": round(plausibility, 2),
            "explanation": explanation,
            "closest_known_match": best_spec["scientific_name"],
            "closest_known_score": round(max(0.0, best_score), 4),
            "top_matches": top_matches,
            "is_unknown": is_unknown,
            "model": f"{MODEL_NAME} + {GEMINI_MODEL}",
            "thresholds": {
                "known_min": KNOWN_THRESHOLD,
                "ambiguous_min": AMBIGUOUS_THRESHOLD,
            },
        }
        return result, [round(float(v), 6) for v in query_emb.tolist()]


clip_service = ClipSpeciesService()
