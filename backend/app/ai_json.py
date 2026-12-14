"""One model call that must answer in JSON matching a schema, with Gemini or Claude.

Whichever AI is set up (see gemini.provider) answers. Raises when none is, or on
any failure, so callers can fall back.
"""

import json

from . import gemini

CLAUDE_MODEL = "claude-haiku-5-5"
_claude = None


def ask_json(system: str, text: str, schema: dict, max_tokens: int = 4096) -> dict:
    provider = gemini.provider()
    if provider == "gemini":
        from google.genai import types

        response = gemini.generate(text, types.GenerateContentConfig(
            system_instruction=system, response_mime_type="application/json",
            response_json_schema=schema, thinking_config=gemini.thinking()))
        return json.loads(response.text)
    if provider == "anthropic":
        global _claude
        if _claude is None:
            import anthropic

            _claude = anthropic.Anthropic(timeout=30, max_retries=1)
        response = _claude.messages.create(
            model=CLAUDE_MODEL, max_tokens=max_tokens, system=system, messages=[{"role": "user", "content": text}],
            output_config={"effort": "low", "format": {"type": "json_schema", "schema": schema}},
        )
        if response.stop_reason != "end_turn":
            raise RuntimeError(f"model stopped with {response.stop_reason}")
        return json.loads(next(b.text for b in response.content if b.type == "text"))
    raise RuntimeError("no_ai")
