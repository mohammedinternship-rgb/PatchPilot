"""Free-tier LLM factory supporting Google Gemini API and Groq."""

import logging
from typing import Any

from app.config import get_settings

logger = logging.getLogger(__name__)
settings = get_settings()


def get_llm(provider: str | None = None) -> Any | None:
    """Return a configured free-tier LangChain chat model, or None if no key is set."""
    chosen = (provider or settings.llm_provider).lower()

    if chosen == "gemini" and settings.google_api_key:
        from langchain_google_genai import ChatGoogleGenerativeAI

        return ChatGoogleGenerativeAI(
            model=settings.gemini_model,
            google_api_key=settings.google_api_key,
            temperature=0.1,
            max_retries=2,
            timeout=20,
        )

    if chosen == "groq" and settings.groq_api_key:
        from langchain_groq import ChatGroq

        return ChatGroq(
            model=settings.groq_model,
            api_key=settings.groq_api_key,
            temperature=0.1,
            max_retries=2,
            timeout=20,
        )

    logger.info("No API key set for LLM provider '%s'; using deterministic demo/fallback mode.", chosen)
    return None
