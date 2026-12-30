"""Which topics a review praises or complains about, by keywords (en, ar, fr, de) and its stars.

A review is cut into clauses ("clean, but no water"). In a clause a topic is found by:
- a word that already says which way it goes ("clean", "dirty"); a negation turns it round ("not clean");
- or the topic's name ("the water"), judged by the nearest opinion word ("cut", "great"), else by
  "no ..." right before it, else by the stars (4-5 praise, 1-2 complaint, 3 nothing).
"""

import re

MIN_REPEAT = 2  # "repeated": said in at least this many reviews

_ARABIC_MARKS = re.compile("[\u064b-\u065f\u0670\u0640]")
_ARABIC_LETTERS = str.maketrans({"أ": "ا", "إ": "ا", "آ": "ا", "ى": "ي", "ة": "ه", "ؤ": "و", "ئ": "ي", "’": "'"})


def normalize(text: str) -> str:
    return _ARABIC_MARKS.sub("", text.lower()).translate(_ARABIC_LETTERS)


# topic: language: (names, good words, bad words). Words are separated by "|"; a phrase has spaces.
TOPICS = {
    "cleanliness": {
        "en": ("cleanliness|hygiene", "clean|cleanest|spotless|spotlessly|tidy", "dirty|filthy|dusty|dust|smelly|smell|cockroaches|insects"),
        "ar": ("نظافه|نضافه", "نظيف|نضيف|مرتب", "وسخ|وسخه|قذر|غبره|غبار|ريحه|صراصير|حشرات"),
        "fr": ("propreté|ménage", "propre|propres|impeccable", "sale|sales|poussière|saleté|odeur|cafards|insectes"),
        "de": ("sauberkeit|hygiene", "sauber|ordentlich", "schmutzig|dreckig|staubig|schmutz|dreck|gestank|kakerlaken|ungeziefer"),
    },
    "quiet": {
        "en": ("", "quiet|peaceful|calm|tranquil", "noisy|noise|loud"),
        "ar": ("", "هادي|هاديه|هدوء|رايق", "ضجه|ضجيج|ازعاج|دوشه|مزعج"),
        "fr": ("", "calme|tranquille|paisible", "bruyant|bruyante|bruit"),
        "de": ("", "ruhig|ruhe", "laut|lärm|hellhörig"),
    },
    "location": {
        "en": ("location|neighbourhood|neighborhood|area", "central", "remote"),
        "ar": ("موقع|حاره|منطقه", "قريب", "بعيد"),
        "fr": ("emplacement|quartier|situation", "central|centrale", "isolé|loin"),
        "de": ("lage|gegend|umgebung", "zentral|zentrale", "abgelegen"),
    },
    "host": {
        "en": ("host|hosts|owner|welcome|hospitality", "hospitable|welcoming|kind|helpful|friendly", "rude|unfriendly|unhelpful"),
        "ar": ("مضيف|صاحب البيت|صاحب المكان|استقبال|تعامل|ضيافه", "مضياف|لطيف|خدوم|ودود|محترم", "فظ|قليل ذوق"),
        "fr": ("hôte|hôtes|propriétaire|accueil", "accueillant|accueillante|adorable|serviable|gentil|chaleureux", "impoli|désagréable"),
        "de": ("gastgeber|gastgeberin|vermieter|empfang|gastfreundschaft", "gastfreundlich|hilfsbereit|freundlich|nett", "unfreundlich|unhöflich"),
    },
    "comfort": {
        "en": ("bed|beds|mattress|furniture", "comfortable|comfy|cozy|cosy|spacious", "uncomfortable|cramped"),
        "ar": ("تخت|تخوت|سرير|فرشه|فرش", "مريح|واسع", "ضيق"),
        "fr": ("lit|lits|matelas|meubles", "confortable|spacieux|spacieuse", "inconfortable|exigu"),
        "de": ("bett|betten|matratze|möbel", "bequem|gemütlich|komfortabel|geräumig", "unbequem|eng"),
    },
    "water": {
        "en": ("water|shower", "", ""),
        "ar": ("مي|ميه|ماء|مياه|دوش", "", ""),
        "fr": ("eau|douche", "", ""),
        "de": ("wasser|warmwasser|dusche", "", ""),
    },
    "electricity": {
        "en": ("electricity|power|generator", "", "blackout|blackouts"),
        "ar": ("كهربا|كهرباء|مولده", "", ""),
        "fr": ("électricité|courant|générateur", "", ""),
        "de": ("strom|elektrizität|generator", "", "stromausfall|stromausfälle"),
    },
    "internet": {
        "en": ("internet|wifi|wi fi|connection", "", ""),
        "ar": ("انترنت|نت|واي فاي", "", ""),
        "fr": ("internet|wifi|wi fi|connexion", "", ""),
        "de": ("internet|wlan|wifi|empfang netz", "", ""),
    },
    "temperature": {
        "en": ("heating|heater|air conditioning|ac|fan", "warm|cool", "freezing|cold inside|too cold|too hot"),
        "ar": ("تدفيه|مكيف|صوبيا|مروحه", "دافي", "برد|شوب"),
        "fr": ("chauffage|climatisation|clim|ventilateur", "", "trop froid|trop chaud|glacial"),
        "de": ("heizung|klimaanlage|ventilator", "warm", "eiskalt|zu kalt|zu heiß"),
    },
    "view": {
        "en": ("view|views|garden|terrace|balcony", "", ""),
        "ar": ("منظر|اطلاله|جنينه|حديقه|تراس|بلكون|بلكونه", "", ""),
        "fr": ("vue|jardin|terrasse|balcon", "", ""),
        "de": ("aussicht|ausblick|garten|terrasse|balkon", "", ""),
    },
    "pool": {
        "en": ("pool", "", ""),
        "ar": ("مسبح|بركه", "", ""),
        "fr": ("piscine", "", ""),
        "de": ("pool|schwimmbad", "", ""),
    },
    "kitchen": {
        "en": ("kitchen|fridge|stove", "", ""),
        "ar": ("مطبخ|براد|غاز", "", ""),
        "fr": ("cuisine|frigo|réfrigérateur", "", ""),
        "de": ("küche|kühlschrank|herd", "", ""),
    },
    "parking": {
        "en": ("parking", "", ""),
        "ar": ("موقف|مصف|كراج", "", ""),
        "fr": ("parking|stationnement", "", ""),
        "de": ("parkplatz|parken", "", ""),
    },
    "safety": {
        "en": ("safety|security", "safe|secure", "unsafe|dangerous"),
        "ar": ("امان", "امن|امان", "خطر|مو امان"),
        "fr": ("sécurité", "sûr|sécurisé", "dangereux"),
        "de": ("sicherheit", "sicher", "unsicher|gefährlich"),
    },
    "value": {
        "en": ("price|value", "cheap|affordable|worth", "expensive|overpriced"),
        "ar": ("سعر|اسعار", "رخيص|بيستاهل", "غالي|غاليه"),
        "fr": ("prix|rapport qualité", "abordable|bon marché", "cher|chère"),
        "de": ("preis|preis leistung", "günstig|preiswert", "teuer|überteuert"),
    },
    "accuracy": {
        "en": ("", "as described|as advertised|like the photos|like the pictures|accurate", "misleading|different from the photos|different from the pictures"),
        "ar": ("", "متل الصور|مثل الصور|زي الصور|متل الوصف|مثل الوصف|مطابق", "غير الصور|مختلف عن الصور|مو متل الصور|مو مثل الصور"),
        "fr": ("", "conforme|comme sur les photos|fidèle", "trompeur|différent des photos"),
        "de": ("", "wie beschrieben|wie auf den fotos|wie auf den bildern", "irreführend|anders als auf den fotos"),
    },
}

# Opinion words that go with any topic's name.
OPINIONS = {
    "en": ("good|great|excellent|amazing|perfect|beautiful|lovely|nice|wonderful|fantastic|fine|strong|fast|reliable|works|worked|work|working|available|stable|enjoyed|loved",
           "bad|poor|terrible|awful|horrible|weak|slow|broken|cut|cuts|outage|outages|problem|problems|issue|issues|complaint|complaints|missing|disappointing|unreliable|stopped"),
    "ar": ("حلو|منيح|ممتاز|رايع|جيد|جميل|بيجنن|خرافي|احلي|اجمل|اطيب|احسن|قوي|سريع|شغال|موجود|متوفر|طيب|مناسب|ممتازه",
           "سيء|سيي|عاطل|ضعيف|بطيء|بطيي|خربان|معطل|مقطوع|مقطوعه|بتنقطع|انقطع|انقطعت|تنقطع|قطع|مشكله|مشاكل|بشع"),
    "fr": ("bon|bonne|bien|super|excellent|excellente|magnifique|parfait|parfaite|beau|belle|agréable|génial|rapide|fiable|marche|marchait|fonctionne|fonctionnait",
           "mauvais|mauvaise|mal|terrible|horrible|faible|lent|lente|cassé|coupé|coupée|coupure|coupures|panne|pannes|problème|problèmes|décevant"),
    "de": ("gut|toll|super|großartig|ausgezeichnet|wunderbar|wunderschön|schön|perfekt|herrlich|schnell|stabil|zuverlässig|funktioniert|funktionierte|vorhanden",
           "schlecht|furchtbar|schrecklich|schwach|langsam|kaputt|ausfall|ausfälle|ausgefallen|problem|probleme|defekt|enttäuschend|funktionierte nicht|funktioniert nicht|ging nicht|fiel aus"),
}

NEGATORS = {
    "en": "not|no|never|without|hardly|nothing|nobody",
    "ar": "مو|مش|ما|مافي|مفي|مانو|مانها|ليس|ليست|لم|لا|غير|بدون|بلا|عدم",
    "fr": "pas|ne|jamais|aucun|aucune|sans|peu",
    "de": "nicht|kein|keine|keinen|keinem|nie|niemals|ohne|kaum|wenig",
}
# The negators that say a thing is missing: "no water", "ما في مي", "pas d'eau", "kein Strom".
ABSENT = {
    "en": "no|without|not any",
    "ar": "مافي|مفي|بدون|بلا|ما في|ما فيه|لا يوجد|ما كان في|ما عنا",
    "fr": "sans|aucun|aucune|pas d|pas de",
    "de": "kein|keine|keinen|ohne",
}
# Words that start with "و" themselves; on any other word a leading "و" means "and".
OWN_WAW = {"وسخ", "وسخه", "واسع", "واسعه", "واي"}
STOPPERS = {"and", "or", "und", "oder", "et", "ou", "او"}
STOPWORDS = {
    "en": "the|and|was|is|were|very|we|it|with|there|had|a|of",
    "fr": "le|la|les|et|était|très|est|nous|une|un|de|avec",
    "de": "der|die|das|und|war|sehr|ist|wir|es|mit|ein|eine|alles|gab",
}
_SPLIT = re.compile(r"[.!?؟,،;؛:\n()]+|\b(?:but|however|though|mais|cependant|aber|jedoch)\b|(?<!\S)(?:و?لكن|بس)(?!\S)")
_DE_ENDINGS = ("e", "en", "er", "es", "em", "n", "s")
_AR_PREFIXES = ("وبال", "وال", "بال", "فال", "عال", "هال", "لل", "ال", "و", "ف", "ب", "ل", "ع")
_AR_SUFFIXES = ("ها", "ين", "ه", "ا")


def _words(text: str) -> list[str]:
    return [w for w in normalize(text).split("|") if w]


def _forms(token: str, lang: str) -> set[str]:
    """The token and what it may be an inflection of."""
    forms = {token}
    if lang == "ar":
        forms |= {token[len(p):] for p in _AR_PREFIXES if token.startswith(p) and len(token) - len(p) >= 2}
        forms |= {f[:-len(s)] for f in list(forms) for s in _AR_SUFFIXES if f.endswith(s) and len(f) - len(s) >= 3}
    elif lang == "de":
        forms |= {token[:-len(e)] for e in _DE_ENDINGS if token.endswith(e) and len(token) - len(e) >= 3}
    elif lang == "fr" and len(token) > 3 and token.endswith("s"):
        forms.add(token[:-1])
    return forms


def _find(tokens: list[set[str]], phrase: str) -> list[tuple[int, int]]:
    """(start, end) of every place the phrase stands in the clause."""
    words = phrase.split()
    n = len(words)
    return [(i, i + n) for i in range(len(tokens) - n + 1) if all(words[j] in tokens[i + j] for j in range(n))]


def _language(clauses: list[list[str]]) -> str:
    words = [w for clause in clauses for w in clause]
    if any("\u0600" <= c <= "\u06ff" for w in words for c in w):
        return "ar"
    scores = {}
    for lang in ("en", "fr", "de"):
        known = set(_words(STOPWORDS[lang])) | set(_words("|".join(OPINIONS[lang]))) | set(_words(NEGATORS[lang]))
        for by_lang in TOPICS.values():
            known |= set(_words("|".join(by_lang[lang])))
        scores[lang] = sum(bool(_forms(w, lang) & known) for w in words)
    return max(scores, key=scores.get)


def _clauses(text: str) -> list[list[str]]:
    text = normalize(text)
    text = re.sub(r"\b(?:not only|nicht nur|pas seulement)\b", " ", text)
    text = re.sub(r"(?<!\S)ما (احلي|اجمل|اطيب|احسن|الذ)(?!\S)", r"كتير \1", text)  # "how lovely!", not "not lovely"
    text = text.replace("can't", "can not").replace("won't", "will not")
    text = re.sub(r"n't\b", " not", text)
    text = re.sub(r"\bn'", "ne ", text).replace("'", " ").replace("-", " ")
    return [words for part in _SPLIT.split(text) if (words := re.findall(r"\w+", part))]


def _joined(word: str) -> bool:
    return word.startswith("و") and word not in OWN_WAW


def _negated(clause: list[str], start: int, lang: str) -> bool:
    negators = set(_words(NEGATORS[lang]))
    for i in range(start - 1, max(start - 4, -1), -1):
        word = clause[i]
        if word in negators or (lang == "ar" and word[:1] == "و" and word[1:] in negators):
            return True
        if word in STOPPERS or (lang == "ar" and _joined(word)):
            return False
    return False


def _clause_mentions(clause: list[str], lang: str, stars: int | None) -> set[tuple[str, str]]:
    tokens = [_forms(w, lang) for w in clause]

    def spans(words: str) -> list[tuple[int, int]]:
        return [span for phrase in _words(words) for span in _find(tokens, phrase)]

    def negated(start: int) -> bool:
        # A word in "وهادي" is joined by "and": nothing before it negates it.
        if lang == "ar" and _joined(clause[start]) and clause[start][1:] not in _words(NEGATORS[lang]):
            return False
        return _negated(clause, start, lang)

    opinions = []  # (position, is good)
    good_words, bad_words = OPINIONS[lang]
    bad = spans(bad_words)
    taken = {i for a, b in bad for i in range(a, b)}
    for start, _ in bad:
        opinions.append((start, negated(start)))
    for start, _ in spans(good_words):
        if start not in taken:
            opinions.append((start, not negated(start)))

    found: set[tuple[str, str]] = set()
    polarity = {True: "praise", False: "complaint"}
    any_specific = False
    names = []  # (topic, start, end)
    for topic, by_lang in TOPICS.items():
        topic_names, good, bad_specific = by_lang[lang]
        covered: set[int] = set()
        # longest phrases first, so "مو متل الصور" is read before "متل الصور"
        specific = [(a, b, True) for a, b in spans(good)] + [(a, b, False) for a, b in spans(bad_specific)]
        for start, end, is_good in sorted(specific, key=lambda s: s[0] - s[1]):
            if covered & set(range(start, end)):
                continue
            covered |= set(range(start, end))
            found.add((topic, polarity[is_good != negated(start)]))
            any_specific = True
        names += [(topic, start, end) for start, end in spans(topic_names)]

    absent = spans(ABSENT[lang])
    for topic, start, _ in names:
        if any(t == topic for t, _ in found):
            continue
        def joined(at: int, start: int = start) -> bool:  # an "and" stands between the opinion and the name
            return any(w in STOPPERS or (lang == "ar" and _joined(w)) for w in clause[min(at, start) + 1:max(at, start) + 1])

        near = [(joined(at), abs(at - start), at < start, good) for at, good in opinions]
        # "no water", but not "no problem with water": no opinion word between the "no" and the name
        if any(0 <= start - b <= 2 and not any(b <= at < start for at, _ in opinions) for _, b in absent):
            found.add((topic, "complaint"))
        elif near:
            found.add((topic, polarity[min(near)[3]]))
        elif not any_specific and stars is not None and stars != 3:
            found.add((topic, polarity[stars > 3]))
    return found


def mentions(text: str, stars: int | None, lang: str | None = None) -> set[tuple[str, str]]:
    """The (topic, "praise" or "complaint") pairs one review says."""
    clauses = _clauses(text)
    lang = lang or _language(clauses)
    return {pair for clause in clauses for pair in _clause_mentions(clause, lang, stars)}


def summarize(reviews: list[tuple[str, int]]) -> tuple[list[tuple[str, int]], list[tuple[str, int]]]:
    """From (text, stars): the repeated praise and complaints as (topic, number of reviews), most said first."""
    counts: dict[tuple[str, str], int] = {}
    for text, stars in reviews:
        for pair in mentions(text, stars):
            counts[pair] = counts.get(pair, 0) + 1

    def repeated(kind: str) -> list[tuple[str, int]]:
        order = list(TOPICS)
        return sorted(((t, n) for (t, k), n in counts.items() if k == kind and n >= MIN_REPEAT),
                      key=lambda item: (-item[1], order.index(item[0])))

    return repeated("praise"), repeated("complaint")
