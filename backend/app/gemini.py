"""Google Gemini for the assistant and smart search (when GEMINI_API_KEY is set).

AI_PROVIDER=gemini or anthropic picks one; without it, Gemini is used when its key
is set, otherwise Claude when its credentials are. GEMINI_MODEL picks the model.
"""

import os

DEFAULT_MODEL = "gemini-3.5-flash-lite"  # quick and cheap; GEMINI_MODEL overrides it
_client = None


def has_key() -> bool:
    return bool(os.environ.get("GEMINI_API_KEY"))


def model() -> str:
    return os.environ.get("GEMINI_MODEL") or DEFAULT_MODEL


def client():
    global _client
    if _client is None:
        from google import genai

        _client = genai.Client(
            api_key=os.environ["GEMINI_API_KEY"],
            http_options=genai.types.HttpOptions(timeout=30_000),  # milliseconds
        )
    return _client


def thinking():
    """Little thinking: these are short, simple steps."""
    from google.genai import types

    return types.ThinkingConfig(thinking_level=os.environ.get("GEMINI_THINKING", "low"))


def provider() -> str | None:
    """Which AI to use: "gemini", "anthropic", or None when neither is set up."""
    from .ai_search import has_anthropic_credentials

    chosen = os.environ.get("AI_PROVIDER", "").lower()
    if chosen == "gemini":
        return "gemini" if has_key() else None
    if chosen == "anthropic":
        return "anthropic" if has_anthropic_credentials() else None
    if has_key():
        return "gemini"
    return "anthropic" if has_anthropic_credentials() else None
