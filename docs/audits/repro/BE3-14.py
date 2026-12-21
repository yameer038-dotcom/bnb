"""BE3 smart search with the AI: the numbers the model returns are not limited. A huge number (the model copying
"99999999999999999999999 people" from the search text, or any odd answer) reaches SQLite as an integer that does not
fit in 64 bits, and the search answers HTTP 500. The free rules cannot do this (their numbers have at most 7 digits).
Uses a fake model, as the tests do. Run: python docs/audits/repro/BE3-14.py   (fails today)."""
import _be3_env as env

client = env.make_client()
from app import ai_search  # noqa: E402
from app.ai_search import StayFilters  # noqa: E402

ai_search.has_credentials = lambda: True
bad = []
for field in ("guests", "max_price", "min_bedrooms"):
    ai_search.reset()
    ai_search.ask_model = lambda text, field=field: ("stays", StayFilters(**{field: 10**30}))
    code = client.get("/api/search", params={"q": "a farm for lots of people please"}).status_code
    print(f"model says {field} = 10**30 -> HTTP {code}")
    if code >= 500:
        bad.append(field)
assert not bad, f"BUG: an out-of-range number from the model gives HTTP 500 ({bad})"
