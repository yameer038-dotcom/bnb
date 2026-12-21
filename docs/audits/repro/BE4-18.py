"""BE4-18 (Claude provider): an answer cut off by max_tokens in the middle of a tool call is saved with an unanswered tool_use.

run_turn only runs the tools when stop_reason == "tool_use". If Claude stops with "max_tokens" while its message holds a tool_use
block, the loop ends, the assistant message is appended to the history and the conversation is saved. Anthropic's API refuses a
history in which a tool_use has no tool_result straight after it (400), so every later message in that conversation falls back to the
free search for ever (the browser keeps the same conversation id).

This script only checks the saved shape (it cannot call the real API). Exit 0 = every tool_use in the stored history has its
tool_result, exit 1 = one is left open."""
import logging, sys
from _be4_env import make_client
from app.db import SessionLocal
from app.features import assistant
from app.features.assistant import AssistantConversation
from tests.test_assistant import reply, text, tool

logging.disable(logging.CRITICAL)
with make_client() as client:
    assistant.available = lambda: True
    assistant._allowed_today = lambda: True
    assistant.gemini.provider = lambda: "anthropic"
    cut = reply(text("Let me look"), tool("search_stays", city="hama"), stop="max_tokens")   # cut off mid-call
    assistant.ask_model = lambda messages: cut
    body = client.post("/api/assistant", json={"message": "a farm in hama", "lang": "en"}).json()
    print("answer:", "fallback" if body["fallback"] else "saved conversation", body["conversation_id"] is not None)
    with SessionLocal() as db:
        stored = db.get(AssistantConversation, body["conversation_id"]).messages["history"]
    open_calls = []
    for i, m in enumerate(stored):
        blocks = m["content"] if isinstance(m["content"], list) else []
        for b in blocks:
            if b.get("type") == "tool_use":
                nxt = stored[i + 1]["content"] if i + 1 < len(stored) and isinstance(stored[i + 1]["content"], list) else []
                if not any(r.get("tool_use_id") == b["id"] for r in nxt):
                    open_calls.append(b["id"])
    print("tool_use blocks with no tool_result in the stored history:", open_calls)
    sys.exit(1 if open_calls else 0)
