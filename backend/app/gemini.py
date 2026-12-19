"""Google Gemini for the assistant and smart search (when GEMINI_API_KEY is set).

AI_PROVIDER=gemini or anthropic picks one; without it, Gemini is used when its key
is set, otherwise Claude when its credentials are. GEMINI_MODEL picks the model.
"""

import os
import time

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


# Tried in turn when a model is busy (503) or over its per-minute limit (429).
FALLBACK_MODELS = ("gemini-3.1-flash-lite",)
BUSY = ("503", "UNAVAILABLE", "429", "RESOURCE_EXHAUSTED")


def models() -> list[str]:
    extra = os.environ.get("GEMINI_FALLBACKS")
    fallbacks = [m.strip() for m in extra.split(",") if m.strip()] if extra is not None else list(FALLBACK_MODELS)
    return list(dict.fromkeys([model(), *fallbacks]))


# After a failed call every feature (assistant, smart search, trip reader) skips the AI for a minute and
# uses its free rules instead, so one slow or down hour does not make each guest wait 30 seconds first.
COOL_DOWN = 60  # seconds
_failed_at = float("-inf")


def cooling_down() -> bool:
    return time.monotonic() - _failed_at < COOL_DOWN


def note_failure() -> None:
    global _failed_at
    _failed_at = time.monotonic()


def reset_failure() -> None:
    global _failed_at
    _failed_at = float("-inf")


def generate(contents, config):
    """generate_content on the chosen model, then on the fallbacks while the model is busy."""
    if cooling_down():
        raise RuntimeError("the AI failed a moment ago: using the free rules")
    names = models()
    for i, name in enumerate(names):
        try:
            return client().models.generate_content(model=name, contents=contents, config=config)
        except Exception as error:
            if i == len(names) - 1 or not any(mark in str(error) for mark in BUSY):
                note_failure()
                raise
