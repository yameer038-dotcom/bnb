"""BE4-01: the first message of an assistant conversation holds the database write lock while the AI thinks.

db.add(new conversation) is autoflushed by the first tool query, which opens a write transaction in SQLite; it is only
committed when the whole turn ends. Everyone else who needs to write (sign in, book, sign up) waits, and after SQLite's
5 second default they get "database is locked" (an error 500).

The script pretends the AI is slow on its second round (7 seconds) and, while it "thinks", (a) asks for the write lock
from another connection and (b) signs somebody up through the app. Exit 0 = fine, exit 1 = the bug is there."""
import sqlite3, sys, threading, time
from pathlib import Path
from _be4_env import make_client, TMP
from tests.test_assistant import reply, text, tool
from app.features import assistant

db_file = Path(TMP, "repro.db")
seen = {}

with make_client(raise_errors=False) as client:
    assistant.available = lambda: True
    assistant._allowed_today = lambda: True
    assistant.gemini.provider = lambda: "anthropic"
    calls = []

    def signup():
        began = time.monotonic()
        r = client.post("/api/auth/signup", json={"email": "someone@example.com", "password": "long enough", "name": "Someone",
                                                   "role": "guest", "accept_terms": True})
        seen["signup"] = (r.status_code, round(time.monotonic() - began, 1))

    def slow_model(messages):
        calls.append(1)
        if len(calls) == 1:  # round 1: the model asks for a search (the tool query autoflushes the new conversation)
            return reply(tool("search_stays", city="hama", type=None, guests=None, max_price_usd=None, min_bedrooms=None, amenities=[],
                              families_only=False, power_all_day=False, day_use=False, kind="night", check_in=None, check_out=None),
                         stop="tool_use")
        # round 2: "the AI is thinking". Can another writer get in now?
        other = sqlite3.connect(db_file, timeout=0.3)
        try:
            other.execute("BEGIN IMMEDIATE")
            seen["lock"] = "free"
            other.execute("ROLLBACK")
        except sqlite3.OperationalError as error:
            seen["lock"] = f"HELD ({error})"
        finally:
            other.close()
        if len(calls) == 2:
            t = threading.Thread(target=signup); t.start()
            time.sleep(7)  # a slow answer
            t.join()
        return reply(text("Here you go."))

    assistant.ask_model = slow_model
    body = client.post("/api/assistant", json={"message": "a farm in Hama", "lang": "en"}).json()
    print("assistant answered, fallback:", body["fallback"])
    print("another writer, while the AI was thinking :", seen["lock"])
    print("a sign-up at that moment (status, seconds) :", seen["signup"], "(expected 201 in well under a second)")
    first = seen["lock"]

    # The same with a conversation that already exists: the lock is not held.
    calls[:] = [1]; seen.clear()
    client.post("/api/assistant", json={"message": "and in Hama again", "lang": "en", "conversation_id": body["conversation_id"]})
    print("2nd message of the same conversation       :", seen["lock"])
    ok = first == "free" and "signup" in seen or first == "free"
    sys.exit(0 if first == "free" else 1)
