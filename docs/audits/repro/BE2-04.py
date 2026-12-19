"""BE2-04: the assistant has two rides with the same driver (arrival and departure); the first draft is lost."""
from _env import make_client, ROOT  # noqa
import json
from types import SimpleNamespace
from datetime import date, timedelta
from app.features import assistant
from tests.test_assistant import reply, text, tool, Block

with make_client() as client:
    assistant.available = lambda: True
    assistant._allowed_today = lambda: True
    assistant.gemini.provider = lambda: "anthropic"
    d = client.get("/api/transport", params={"start": "airport_damascus", "end": "damascus"}).json()[0]["id"]
    day1, day2 = str(date.today() + timedelta(days=10)), str(date.today() + timedelta(days=14))
    queue = [
        reply(tool("propose_ride", driver_id=d, date=day1, time="14:00", start="airport_damascus", end="damascus", passengers=2, flight=None),
              tool("propose_ride", driver_id=d, date=day2, time="09:00", start="damascus", end="airport_damascus", passengers=2, flight=None), stop="tool_use"),
        reply(text("Both rides are ready.")),
    ]
    assistant.ask_model = lambda messages: queue.pop(0)
    body = client.post("/api/assistant", json={"message": "pick me up and take me back", "lang": "en"}).json()
    print("drafts returned:", [(x["date"], x["start"], x["end"]) for x in body["drafts"]])
    assert len(body["drafts"]) == 2, "model was told both are ready, the person only gets one button"
    print("PASS")
