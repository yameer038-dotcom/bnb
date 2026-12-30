"""Plain rules (no AI) that spot a message asking to pay or to carry on outside the app, in English, Arabic, French and German.

The result only shows a warning and puts the message in the admin's queue: nothing is blocked, so a rare wrong
match costs little. Still, ordinary talk about paying cash on arrival must never match.
"""

import re
import unicodedata

MARKS = str.maketrans({"ة": "ه", "ى": "ي", "ـ": None, "\u200b": None, "\u200c": None, "\u200d": None, "\u200e": None, "\u200f": None})


def normalize(text: str) -> str:
    """Lower case, without accents, Arabic vowel marks or hamzas, so one spelling in a rule covers the usual ones."""
    plain = unicodedata.normalize("NFKD", text.casefold())
    return "".join(c for c in plain if not unicodedata.combining(c)).translate(MARKS)


GAP = r"[^.!?؟\n]{0,40}"  # a few words within one sentence
# Between "send" and "deposit": not across a comma, and not when something else is being sent or it is only about timing.
NOT_MONEY = r"price|cost|receipt|proof|photos?|copy|passports?|address|papers|id|before|after|avant|apres|papiers|adresse|vor|nach|ausweise?"
TO_MONEY = rf"(?:(?!\b(?:{NOT_MONEY})\b)[^.,!?؟،\n]){{0,40}}"
NEAR = r"[^.,!?؟،\n]{0,25}"
AMOUNT = r"(?:\$ ?\d+|\d+ ?\$|\d+ ?(?:dollars?|usd|euros?|€)|€ ?\d+)"
PAY = r"\b(?:pay\w*|pai\w*|regl\w*|zahl\w*|bezahl\w*)"
APP = r"(?:whats ?app|wats ?app|telegramm?\b|viber\b)"
APP_AR = r"(?:[وا]تس(?:[اآ]ب|ب)?\b|واتساب|تل[يغ]?[غج]رام|تي?ليجرام|تيليغرام|فايبر)"

RULES = {
    "transfer_service": [
        r"western ?union|money ?gram|paypal|payoneer|\brevolut\b|transferwise|\b(?:via|by|through) wise\b",
        r"\b(?:bank|wire) transfer|\bbank account\b|\bvirement\b|compte bancaire|\bbankkonto|\b(?:u|ue)berweis",
        r"ويسترن|مونيغرام|موني ?غرام|باي ?بال|حوال(?:ه|ات)\b|تحويل بنكي|حساب (?:ال)?بنكي|حسابي (?:ب|في )(?:ال)?بنك",
    ],
    "send_money": [
        # English: send or transfer money; pay or transfer to "this number"
        rf"\b(?:send|transfer|wire)\b{TO_MONEY}(?:\b(?:money|deposit|advance|down ?payment|payment|amount|(?<!in )cash)\b(?! in cash)|{AMOUNT})",
        rf"\b(?:deposit|pay\w*)\b{TO_MONEY}\bby (?:money )?transfer\b",
        rf"\b(?:pay|send|transfer|wire|deposit)\b{GAP}\b(?:to|on) (?:this|my|the following) (?:number|account|wallet)\b",
        # French
        rf"\b(?:envo(?:ie|yez|yer)|transfer(?:e|ez|er)|vers(?:e|ez|er))\b{TO_MONEY}\b(?:argent|acompte|arrhes|somme|montant|paiement)\b",
        rf"\b(?:envo|pa[yi]|vers|transfer)\w*{GAP}\b(?:a ce|sur ce|a mon|sur mon) (?:numero|compte)\b",
        # German
        rf"\b(?:schick|send(?:e|en)\b){TO_MONEY}\b(?:geld|anzahlung|betrag|zahlung)\b",
        rf"\b(?:geld|anzahlung|betrag|zahl\w*|schick\w*){GAP}\b(?:an|auf) (?:diese|meine|folgende)\w* (?:nummer|konto)\b",
        # Arabic: "send me the deposit", "transfer the money", "... to this number"
        rf"(?:ابعت|بعتلي|بعتيلي|ارسل|حوللي|حولولي|بحول|تحول|احول){NEAR}(?:مصاري|مصريات|عربون|دفعه|مبلغ|فلوس|دولار)",
        r"حولي (?:ال)?(?:مصاري|مصريات|عربون|دفعه|مبلغ|فلوس|\d|خمسين|مي[هة] )",  # "حولي" alone also means "around me"
        r"حول(?:وا)? (?:ال)?(?:مصاري|مصريات|فلوس)",
        rf"(?:ادفع|دفاع|ابعت|بعت|حول|ارسل){GAP}(?:على|عل|ع) ?(?:هالرقم|هاد الرقم|هذا الرقم|رقمي|حسابي)",
        rf"(?:مصاري|عربون|مبلغ|فلوس){GAP}(?:على|عل|ع) ?(?:هالرقم|هاد الرقم|هذا الرقم|رقمي|حسابي)",
    ],
    "other_app": [
        rf"\b{APP} (?:me|us)\b|\b(?:my|your) {APP}|\b(?:do you have|have you got|are you on) {APP}",
        rf"\b(?:on|via|by|through) {APP}",
        rf"\b(?:message|text|write|contact|reach|call|add|ping|continue|talk|chat)\b{NEAR}{APP}",
        rf"\b(?:sur|par|via) {APP}|\bmon {APP}|\b(?:ecri|contact|appel|envo|continu|parl|ajout)\w*{GAP}{APP}",
        rf"\b(?:auf|uber|ueber|per|bei) {APP}|\bmein\w* {APP}|\b(?:schreib|kontaktier|ruf|meld|schick)\w*{GAP}{APP}",
        rf"(?:راسل|ابعت|بعت|حاكي|احكي|نحكي|كلم|تواصل|اتصل|ضيف|دق|رن|رقمي|عندك){GAP}{APP_AR}",
        rf"(?:على |عل|ع ?)(?:ال)?{APP_AR}",
    ],
    "outside_app": [
        r"\b(?:outside(?: of)?|off) (?:the |this )?(?:app\b|platform\b|website\b)",
        r"\bwithout (?:the |this )?(?:app\b|platform\b)",
        rf"{PAY}{GAP}(?:\bnot (?:through|via|in) (?:the )?(?:app|platform)\b|\bohne (?:die )?(?:app|plattform)\b)",
        r"sans passer par (?:l ?['’] ?|la )?(?:appli|plateforme)",
        r"(?:en dehors|hors) (?:de )?(?:l ?['’] ?|la |cette |de l ?['’] ?)?(?:appli|plateforme|site\b)",
        r"(?:ausserhalb|vorbei an) (?:der |von der |dieser )?(?:app\b|plattform|webseite)",
        r"(?:خارج|برا|برات|بره|بلا|من غير|بدون) (?:هال|ال)?(?:تطبيق|ابليكيشن|منصه|موقع)",
    ],
    "iban": [r"\biban\b|[اآ]يبان"],
    "crypto": [
        r"\b(?:bitcoin|btc|usdt|tether|ethereum|binance|crypto(?:currency|currencies|monnaies?)?|krypto\w*)\b",
        r"بي?تكوين|كريبتو|عملات? (?:ال)?(?:رقميه|مشفره)|تيثر|بينانس",
    ],
}

_COMPILED = {code: [re.compile(normalize(p)) for p in patterns] for code, patterns in RULES.items()}
_IBAN = re.compile(r"(?<![a-z0-9])[a-z]{2}\d{2}(?:[ -]?[a-z0-9]){11,30}")


def _has_iban_number(text: str) -> bool:
    """A real account number (its check digits add up), so booking references and serial numbers do not match."""
    for match in _IBAN.finditer(text):
        compact = re.sub(r"[ -]", "", match.group())
        for length in range(15, min(len(compact), 34) + 1):  # words may follow the number
            moved = compact[4:length] + compact[:4]
            if int("".join(str(int(c, 36)) for c in moved)) % 97 == 1:
                return True
    return False


def reasons(text: str) -> list[str]:
    """Why this text looks like asking to pay or carry on outside the app; empty for an ordinary message."""
    plain = normalize(text)
    found = [code for code, patterns in _COMPILED.items() if any(p.search(plain) for p in patterns)]
    if "iban" not in found and _has_iban_number(plain):
        found.append("iban")
    return found
