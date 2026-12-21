"""BE4-17: with Claude as the provider, a failed assistant call never starts the 60 second cool-down, and a turn has no 20 second budget.

The known fix OPS-05 says one memory of AI failures is shared and that a turn has a 20 second budget. In assistant.assistant()
only `provider == "gemini"` calls gemini.note_failure(), and only run_turn_gemini checks TURN_SECONDS. With AI_PROVIDER=anthropic
(or only Claude credentials) every guest waits for the full Claude timeout (30 s, one retry) before the free search answers.

Exit 0 = the second request skips the broken AI and answers at once, exit 1 = the broken AI is called again."""
import logging, sys, time
from _be4_env import make_client
from app.features import assistant
from app import gemini

logging.disable(logging.CRITICAL)
with make_client() as client:
    assistant._allowed_today = lambda: True
    assistant.has_credentials = lambda: True
    gemini.provider = lambda: "anthropic"
    calls = []

    def broken(messages):
        calls.append(1)
        raise TimeoutError("Claude did not answer in 30 seconds")

    assistant.ask_model = broken
    for n in range(2):
        r = client.post("/api/assistant", json={"message": "chalet in latakia", "lang": "en"}).json()
        print(f"request {n + 1}: fallback={r['fallback']}  model calls so far={len(calls)}  cooling_down={gemini.cooling_down()}")

    # the turn budget: Gemini's loop stops after TURN_SECONDS, Claude's loop does not look at the clock
    import inspect
    print("run_turn checks TURN_SECONDS:", "TURN_SECONDS" in inspect.getsource(assistant.run_turn),
          "| run_turn_gemini checks it:", "TURN_SECONDS" in inspect.getsource(assistant.run_turn_gemini))
    sys.exit(0 if len(calls) == 1 else 1)
