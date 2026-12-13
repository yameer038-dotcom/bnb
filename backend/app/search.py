import re
import unicodedata

from .data import CITIES, TYPES


# Short words that also appear inside other words, such as "mer" in "summer".
WHOLE_WORDS = {"sea", "mer"}


def normalize(text: str) -> str:
    """Lowercase, drop accents and unify Arabic letter variants so spellings match."""
    decomposed = unicodedata.normalize("NFKD", text.lower())
    text = "".join(c for c in decomposed if not unicodedata.combining(c))
    text = text.replace("farmhouse", "farm").replace("bauernhaus", "bauernhof")
    return text.replace("ة", "ه")


def _mentions(query: str, alias: str) -> bool:
    if alias in WHOLE_WORDS:
        return re.search(rf"\b{alias}\b", query) is not None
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
