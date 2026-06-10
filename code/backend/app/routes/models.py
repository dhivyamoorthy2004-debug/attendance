"""Models route — list models available via LiteLLM / OpenAI-compatible endpoint."""
from __future__ import annotations

import httpx
from fastapi import APIRouter

from config import settings
from app.utils.logger import logger

router = APIRouter()


@router.get("")
async def list_models():
    """
    Fetch the list of models from the configured OpenAI-compatible endpoint.
    Falls back to a hardcoded default list if the endpoint is unavailable.
    """
    try:
        async with httpx.AsyncClient(timeout=5) as client:
            response = await client.get(
                f"{settings.OPENAI_BASE_URL}/models",
                headers={"Authorization": f"Bearer {settings.OPENAI_API_KEY}"},
            )
            response.raise_for_status()
            data = response.json()
            model_ids = [m["id"] for m in data.get("data", [])]
            if not model_ids:
                raise ValueError("Empty model list")
            # Prefix with "openai/" so LiteLLM routes correctly
            models = [f"openai/{mid}" if not mid.startswith("openai/") else mid for mid in model_ids]
            return {"models": models, "default": settings.DEFAULT_MODEL}
    except Exception as exc:
        logger.warning("Could not fetch models from endpoint: %s — returning default", exc)
        return {
            "models": [settings.DEFAULT_MODEL],
            "default": settings.DEFAULT_MODEL,
        }
