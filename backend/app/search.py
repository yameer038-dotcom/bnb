import re
import unicodedata

from .data import CITIES, TYPES


# Short words that also appear inside other words, such as "mer" in "summer"
# or "bet" in "between", so they only count as whole words.
WHOLE_WORDS = {"sea", "mer", "bet", "beit", "bait", "bayt", "dar", "دار", "sham", "shaam", "شام", "شط", "bahr", "mazra", "net", "park", "نت", "cabin", "cabins"}


def normalize(text: str) -> str:
    """Lowercase, drop accents and unify Arabic letter variants so spellings match."""
    decomposed = unicodedata.normalize("NFKD", text.lower())
    text = "".join(c for c in decomposed if not unicodedata.combining(c))
    text = text.replace("farmhouse", "farm").replace("bauernhaus", "bauernhof")
    return text.replace("ة", "ه").replace("ى", "ي").replace("ـ", "")


def mentions(query: str, alias: str) -> bool:
    """Whether a normalized query contains this word or phrase."""
    return _mentions(query, alias)


def _mentions(query: str, alias: str) -> bool:
    if alias in WHOLE_WORDS:
        # Arabic joins "and", "in", "to", "the" onto words: ونت, بالشط, عالبحر.
        prefix = r"(?:و|ب|ل|ف|ك|ع)?(?:ال)?" if re.match(r"[\u0600-\u06ff]", alias) else ""
        return re.search(rf"(?<!\w){prefix}{re.escape(alias)}(?!\w)", query) is not None
    return normalize(alias) in query


def _match(table: dict, query: str) -> str | None:
    for key, row in table.items():
        if any(_mentions(query, alias) for alias in row["aliases"]):
            return key
    return None


def parse_query(text: str) -> tuple[str | None, str | None]:
    """Return the (type, city) mentioned in a free-text search."""
    query = normalize(text)
    return _match(TYPES, query), _match(CITIES, query)
