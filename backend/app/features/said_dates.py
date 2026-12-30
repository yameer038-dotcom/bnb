"""The day someone names in a request, by plain rules in English, Arabic, French and German.

`said_day` gives (day, unclear): the day when it is certain, and whether they spoke of a time that these rules cannot turn into one
day ("next spring", "Friday", "3/4"). The caller then asks, instead of planning for a day nobody chose.
"""

import re
from calendar import monthrange
from datetime import date, timedelta

from ..ai_search import _WORD_TO_NUMBER
from ..booking_rules import _DIGITS
from ..search import normalize

_MONTHS = [
    ("january", "janvier", "januar", "يناير", "كانون الثاني"), ("february", "fevrier", "februar", "فبراير", "شباط"),
    ("march", "mars", "marz", "maerz", "مارس", "اذار"), ("april", "avril", "ابريل", "نيسان"), ("may", "mai", "مايو", "ايار"),
    ("june", "juin", "juni", "يونيو", "حزيران"), ("july", "juillet", "juli", "يوليو", "تموز"), ("august", "aout", "اغسطس", "اب"),
    ("september", "septembre", "سبتمبر", "ايلول"), ("october", "octobre", "oktober", "اكتوبر", "تشرين الاول"),
    ("november", "novembre", "نوفمبر", "تشرين الثاني"), ("december", "decembre", "dezember", "ديسمبر", "كانون الاول"),
]
_MONTH = {name: n for n, names in enumerate(_MONTHS, 1) for name in names}
_ANY_MONTH = "|".join(sorted(map(re.escape, _MONTH), key=len, reverse=True))
_NOT_ALONE = {"may", "march", "mars", "اب"}  # other words too: a month only next to a number or "in", "next"…
_DAY = r"(?<![\d.,/$€£-])([0-3]?\d)(?:st|nd|rd|th|er|\.)?"
_YEAR = r"(?:,? (20\d\d)(?!\d))?"
_DAY_MONTH = re.compile(rf"{_DAY} ?(?:of |de |من )?(?:شهر )?({_ANY_MONTH})(?!\w){_YEAR}")
_MONTH_DAY = re.compile(rf"(?<!\w)({_ANY_MONTH}) (?:the )?([0-3]?\d)(?:st|nd|rd|th)?(?![\d.,]?\d|\w){_YEAR}")
_ISO = re.compile(r"(?<!\d)(20\d\d-\d\d-\d\d)(?!\d)")

# "12-15 March", "between March 12 and 15", "3 or 4 May": which of them is the arrival is for the person to say.
_JOIN = r"(?:st|nd|rd|th|er|\.)? ?(?:-|–|to|till|until|or|and|bis|oder|und|au|ou|et|a|الي|لل?|او|حتي|و) ?(?:the |le |ال)?"
_RANGE = re.compile(rf"(?<!\d)[0-3]?\d{_JOIN}[0-3]?\d(?:st|nd|rd|th|er|\.)? ?(?:of |de |من )?(?:{_ANY_MONTH})(?!\w)|(?<!\w)(?:{_ANY_MONTH}) [0-3]?\d{_JOIN}[0-3]?\d(?!\d)")

_EXACT = [  # the longer ones first
    (2, r"day after tomorrow|apres-demain|apres demain|ubermorgen|بعد بكرا|بعد بكره|بعد غد"),
    (1, r"tomorrow|demain|morgen|بكرا|بكره|غدا"),
    (0, r"today|aujourd['’]hui|heute|اليوم"),
]
_AMOUNT = rf"(\d{{1,3}}|{'|'.join(sorted(map(re.escape, _WORD_TO_NUMBER), key=len, reverse=True))}|an?|une?|einem|einer)"
_UNITS = {"day": r"days?|jours?|tag(?:en|e)?|يوم|ايام", "week": r"weeks?|semaines?|wochen?|اسبوع|اسابيع", "month": r"months?|mois|monat(?:en|e)?|شهر|اشهر|شهور"}
_IN = [(unit, re.compile(rf"(?<!\w)(?:in|dans|بعد) {_AMOUNT} (?:{words})(?!\w)")) for unit, words in _UNITS.items()]
_IN_ARABIC = [("day", 1, "بعد يوم"), ("day", 2, "بعد يومين"), ("week", 1, "بعد اسبوع"), ("week", 2, "بعد اسبوعين"),
              ("month", 1, "بعد شهر"), ("month", 2, "بعد شهرين")]

_UNCLEAR = re.compile(
    r"(?<!\w)(?:(?:next|this|coming|early|late|end of|beginning of) (?:day|week|weekend|month|year|spring|summer|autumn|winter|fall)"
    r"|(?:in|until|before|after|by|early|late|next|this|mid) (?:may|march)|weekend"
    r"|spring|summer|autumn|winter|printemps|en ete|cet ete|l'ete|automne|hiver|fruhling|fruhjahr|sommer|herbst"
    r"|(?:la )?(?:semaine|annee) prochaine|(?:le )?mois prochain|en mars"
    r"|(?:nachste[nrs]?|kommende[nrs]?|diese[nrs]?) (?:woche|monat|jahr|wochenende)"
    r"|mondays?|tuesdays?|wednesdays?|thursdays?|fridays?|saturdays?|sundays?|lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche"
    r"|montag|dienstag|mittwoch|donnerstag|freitag|samstag|sonntag"
    r"|(?:ب|ل)?(?:ال)?(?:اسبوع|شهر|سنه) (?:ال)?(?:جاي|جايه|قادم|قادمه|مقبل)|(?:ب|ل|ع)?ال(?:ربيع|صيف|خريف|شتاء?|عيد)|(?:ب|ل)?رمضان"
    r"|(?:يوم |نهار )(?:الاحد|الاثنين|التنين|الثلاثاء|التلاتا|الاربعاء|الاربعا|الخميس|الجمعه|السبت)"
    rf"|{'|'.join(sorted((re.escape(m) for m in _MONTH if m not in _NOT_ALONE), key=len, reverse=True))})(?!\w)"
    r"|(?<![\d/.])\d{1,2}[/.]\d{1,2}(?:[/.]\d{2,4})?(?![\d/.])")


def _months_on(day: date, months: int) -> date:
    year, month = divmod(day.year * 12 + day.month - 1 + months, 12)
    return date(year, month + 1, min(day.day, monthrange(year, month + 1)[1]))


def _on(today: date, unit: str, n: int) -> date:
    return _months_on(today, n) if unit == "month" else today + timedelta(days=n * (7 if unit == "week" else 1))


def _number(word: str) -> int:
    return int(word) if word.isdigit() else _WORD_TO_NUMBER.get(word, 1)


def said_day(text: str, today: date) -> tuple[date | None, bool]:
    query = " ".join(normalize(text).replace("أ", "ا").replace("إ", "ا").replace("آ", "ا").translate(_DIGITS).split())
    days = {m.group(0) for m in _ISO.finditer(query)} | {(m.group(2), int(m.group(1))) for m in _DAY_MONTH.finditer(query)}
    if _RANGE.search(query) or len(days or {(m.group(1), int(m.group(2))) for m in _MONTH_DAY.finditer(query)}) > 1:
        return None, True
    if iso := _ISO.search(query):
        try:
            return date.fromisoformat(iso.group(1)), False
        except ValueError:
            return None, True
    for pattern, day_at, month_at in ((_DAY_MONTH, 1, 2), (_MONTH_DAY, 2, 1)):
        if m := pattern.search(query):
            month, day = _MONTH[m.group(month_at)], int(m.group(day_at))
            years = [int(m.group(3))] if m.group(3) else range(today.year, today.year + 5)  # five: 29 February
            for year in years:
                if 1 <= day <= monthrange(year, month)[1] and (m.group(3) or date(year, month, day) >= today):
                    return date(year, month, day), False
            return None, True
    unclear = _UNCLEAR.search(query) is not None  # "tomorrow or on Friday"
    if unclear:
        return None, True
    for ahead, words in _EXACT:
        if re.search(rf"(?<!\w)(?:{words})(?!\w)", query):
            return today + timedelta(days=ahead), False
    for unit, pattern in _IN:
        if m := pattern.search(query):
            return _on(today, unit, _number(m.group(1))), False
    for unit, n, words in _IN_ARABIC:
        if re.search(rf"(?<!\w){words}(?!\w)", query):
            return _on(today, unit, n), False
    return None, False
