"""BE2-03: the free search rules read "up to 6 people" as a $6 price limit."""
from _env import make_client, ROOT  # noqa
from app.ai_search import rules

bad = []
for text in ("chalet in latakia for up to 6 people", "house damascus max 4 guests", "farm in homs bis 8 personen"):
    f = rules(text)
    print(f"{text!r}: guests={f.guests} max_price={f.max_price}")
    if f.max_price is not None:
        bad.append(text)
assert not bad, f"people counts read as a price: {bad}"
print("PASS")
