"""BE3 approx_location: the area is looked up by "starts with OR contains", walking the areas in table order. A text such
as "Mezzeh, 10 minutes from the Old City" or "Bab Touma, Old City" contains "old city", which comes first in the table, so
the pin is put in the Old City although the text STARTS with the real area (up to 5 km away for Mezzeh).
Run: python docs/audits/repro/BE3-16.py   (fails today; passes when a text that starts with an area uses that area)."""
import math

import _be3_env as env  # noqa: F401  (puts backend/ on the path)

from app.locations import AREAS, approx_location  # noqa: E402


def km(a, b):
    return math.dist(a, b) * 111


wrong = 0
for text, wanted in (("Mezzeh, 10 minutes from the Old City", "mezzeh"), ("Bab Touma, Old City", "bab touma"), ("Mezzeh, Damascus", "mezzeh")):
    pin = approx_location("p-test", "damascus", {"en": text})
    distance = km(pin, AREAS["damascus"][wanted])
    ok = distance < 1
    wrong += not ok
    print(f"{'ok   ' if ok else 'WRONG'} {text!r:42} pin is {distance:4.1f} km from {wanted}")
assert not wrong, "BUG: a text that starts with an area name is pinned to another area"
