"""The free rules read "up to 6 people" as a price limit of $6 a night as well as 6 guests."""
import _be1_env as env

env.make_client()  # only to set the path and temp folders
from app.ai_search import rules

for text in ("house up to 6 people", "chalet in latakia max 4 guests", "ferme jusqu'a 5 personnes", "haus bis 3 personen"):
    f = rules(text)
    print(f"{text!r:42} guests={f.guests} max_price={f.max_price}")
    assert f.max_price is None, f"BUG: {text!r} got a $ limit of {f.max_price}"
