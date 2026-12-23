"""Google Gemini API (gemini-3.5-flash-lite) ecological chat service."""

from __future__ import annotations

import json
import logging
import os
from typing import Any, Dict, List, Optional

logger = logging.getLogger("agrofind.chat")

GEMINI_MODEL = "gemini-3.5-flash-lite"


def ask_agrobot(
    question: str,
    sighting: Optional[Dict[str, Any]] = None,
    history: Optional[List[Dict[str, str]]] = None,
) -> Dict[str, Any]:
    """Forward user question + sighting JSON to Gemini 2.5 Flash."""
    api_key = os.getenv("GEMINI_API_KEY", "").strip()
    if not api_key or api_key == "your_gemini_api_key_here":
        raise RuntimeError(
            "GEMINI_API_KEY is not configured in backend/.env. "
            "Add your key from Google AI Studio and restart the backend."
        )

    from google import genai
    from google.genai import types

    client = genai.Client(api_key=api_key)

    sighting_json = json.dumps(sighting or {}, indent=2, default=str)
    history_text = ""
    if history:
        recent = history[-6:]
        formatted = []
        for msg in recent:
            role = "Researcher" if msg.get("role") == "user" else "AgroBot"
            formatted.append(f"{role}: {msg.get('text', '')}")
        history_text = "\nRecent conversation:\n" + "\n".join(formatted) + "\n"

    system_instruction = (
        "You are AgroBot, the ecological field assistant inside AgroFind (Nilgiri Biosphere biodiversity platform). "
        "Answer scientifically yet concisely (2–4 sentences unless the researcher asks for more detail). "
        "Ground your response in the provided sighting JSON, explicitly referencing confidence scores, "
        "taxonomy, habitat, elevation, acoustic metrics, or cluster ID when relevant. "
        "If the sighting is an Unknown Candidate, emphasize cautious verification and suggest useful next field evidence. "
        "Never fabricate lab results or claim definitive new species status."
    )

    user_prompt = (
        f"Current Sighting JSON:\n```json\n{sighting_json}\n```\n"
        f"{history_text}\n"
        f"Researcher Question: {question.strip()}"
    )

    response = client.models.generate_content(
        model=GEMINI_MODEL,
        contents=user_prompt,
        config=types.GenerateContentConfig(
            system_instruction=system_instruction,
            temperature=0.4,
            max_output_tokens=450,
        ),
    )

    reply_text = (getattr(response, "text", None) or "").strip()
    if not reply_text:
        reply_text = "I received an empty response from Gemini. Please try rephrasing your question."

    return {
        "reply": reply_text,
        "model": GEMINI_MODEL,
    }
