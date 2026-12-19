"""normalize_phone accepts non-ASCII digits (\\d matches Arabic-Indic digits), so one number can be stored in several spellings."""
import _be1_env as env

env.make_client()
from app.features.trust import normalize_phone
from app.features.handover import whatsapp_digits

ascii_ = normalize_phone("0933123456")
arabic = normalize_phone("09\u0663\u0663\u0661\u0662\u0663\u0664\u0665\u0666")  # 09 + ٣٣١٢٣٤٥٦
print("ascii :", ascii_)
print("arabic:", ascii(arabic), "-> wa.me digits:", ascii(whatsapp_digits(arabic)))
assert arabic is None, "BUG: a phone with Arabic-Indic digits is accepted and stored as typed"
