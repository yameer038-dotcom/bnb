"""BE2-05: one bad date from the model in price_quote / search_stays throws the whole turn away."""
from _env import make_client, ROOT  # noqa
from tests.test_assistant import reply, text, tool
from app.features import assistant

with make_client() as client:
    assistant.available = lambda: True
    assistant._allowed_today = lambda: True
    assistant.gemini.provider = lambda: "anthropic"
    seen = []
    queue = [
        reply(tool("price_quote", place_id="mountain-chalet", check_in="next friday", check_out=None, guests=2, kind="night"), stop="tool_use"),
        reply(text("Sorry, which date exactly?")),
    ]
    def model(messages):
        seen.append(len(messages)); return queue.pop(0)
    assistant.ask_model = model
    body = client.post("/api/assistant", json={"message": "price for next friday", "lang": "en"}).json()
    print("fallback:", body["fallback"], "| reply:", repr(body["reply"]), "| conversation_id:", body["conversation_id"], "| model calls:", len(seen))
    assert body["fallback"] is False, "tool error should go back to the model as {'error': ...}, like car quotes do"
    print("PASS")
