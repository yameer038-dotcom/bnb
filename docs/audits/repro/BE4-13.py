"""BE4-13: three assistant tools are not wrapped by _call, so one badly typed argument throws the whole answer away (the same
failure as BE2-05, which was fixed only for stays, quotes, rides, guides and events).

run_tool calls tool_search_cars, tool_details and trip_builder.clean_trip directly. Gemini does not enforce the tool schema the way
Claude's strict mode does: seats "four" (instead of 4), a missing place_id, or "nights": "two" raise TypeError / KeyError /
ValueError, the whole turn goes to the free search, the conversation is not saved, and the guest loses the answer.

Worse: the handler in assistant() treats ANY exception as an AI outage and calls gemini.note_failure(), so one badly typed argument
also switches the assistant, smart search and trip reader off for EVERY visitor for 60 seconds.

Exit 0 = every case goes back to the model as an {"error": ...} and the turn survives, exit 1 = the turn is thrown away."""
import logging, sys
from _be4_env import make_client
from app import gemini
from app.features import assistant
from tests.test_assistant import g_call, g_text, gemini_reply

logging.disable(logging.CRITICAL)
CASES = {
    "search_cars seats='four'": g_call("search_cars", seats="four"),
    "place_details without place_id": g_call("place_details"),
    "plan_trip nights='two'": g_call("plan_trip", start_date=None, travellers=None, legs=[{"kind": "stay", "city": "hama", "nights": "two"}]),
}
bad = 0
with make_client() as client:
    assistant.available = lambda: True
    assistant._allowed_today = lambda: True
    assistant.gemini.provider = lambda: "gemini"
    for label, call in CASES.items():
        queue = [gemini_reply(call), gemini_reply(g_text("Which seats do you need?"))]
        assistant.ask_gemini = lambda history, queue=queue: queue.pop(0)
        body = client.post("/api/assistant", json={"message": "x", "lang": "en"}).json()
        print(f"{label:34} -> fallback={body['fallback']}  reply={body['reply']!r}  site-wide AI cool-down started: {gemini.cooling_down()}")
        bad += body["fallback"] or gemini.cooling_down()
        gemini.reset_failure()
sys.exit(1 if bad else 0)
