"""BE3 free search rules (app/ai_search.py rules()): a number is taken as "guests" or as a price limit by the words
in FRONT of it ("for", "up to", "under"...) without looking at the word AFTER it. So "for 7 nights" is 7 guests and
"up to 3 bedrooms" is a $3 price limit. Arabic-Indic digits are not read at all. These rules answer every short search
and every search while the AI is busy or over its free-plan limit (15 a minute), so they decide what many people see.
Run: python docs/audits/repro/BE3-05.py   (fails today; passes when all rows below are read correctly)."""
import _be3_env as env

client = env.make_client()
from app import ai_search  # noqa: E402

# (text, guests we expect, max_price we expect)
CASES = [
    ("house in damascus for 7 nights", None, None),
    ("chalet latakia for 3 nights", None, None),
    ("pour 5 jours a damas", None, None),
    ("fur 4 Nachte Damaskus", None, None),
    ("up to 3 bedrooms in homs", None, None),
    ("max 2 rooms house hama", None, None),
    ("up to 5 nights farm", None, None),
    ("شاليه في اللاذقية ل ٦ اشخاص", 6, None),
    ("بيت في دمشق حتى ٥٠ دولار", None, 50),
    ("2026 people", None, None),
    ("chalet latakia for 6 people", 6, None),  # control: must keep working
    ("house damascus under 60$", None, 60),    # control
]
wrong = 0
for text, guests, price in CASES:
    got = ai_search.rules(text)
    ok = (got.guests, got.max_price) == (guests, price)
    wrong += not ok
    print(f"{'ok   ' if ok else 'WRONG'} {ascii(text)[:46]:48} guests={got.guests} max_price={got.max_price}  (expected {guests}, {price})")

body = client.get("/api/search", params={"q": "house in damascus for 7 nights"}).json()
print("\n/api/search 'house in damascus for 7 nights':", body["source"], "guests filter =", body["filters"]["guests"],
      "| 'nothing matched, dropped':", body["relaxed"], "| places:", [p["id"] for p in body["places"]])
assert wrong == 0, f"BUG: {wrong} searches were read wrongly"
