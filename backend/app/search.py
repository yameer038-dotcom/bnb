import re

from .data import CITIES, TYPES


def normalize(text: str) -> str:
    """Lowercase and unify Arabic letter variants so spellings match."""
    text = text.lower().replace("farmhouse", "farm")
    text = re.sub("[أإآ]", "ا", text)
    return text.replace("ة", "ه")


def _match(table: dict, query: str) -> str | None:
    for key, row in table.items():
        if any(normalize(alias) in query for alias in row["aliases"]):
            return key
    return None


def parse_query(text: str) -> tuple[str | None, str | None]:
    """Return the (type, city) mentioned in a free-text search."""
    query = normalize(text)
    return _match(TYPES, query), _match(CITIES, query)
