"""Search filters that features register, so they don't all edit the search code.

A filter reads the request's query parameters (strings) and narrows the results:
- `@query_filter` functions get (select statement, params) and return a statement;
- `@list_filter` functions get (list of places, params) and return a list, for
  conditions SQL can't express easily (such as JSON amenities).
Both run for /api/places and /api/search. Unknown or empty parameters are ignored.
"""

from collections.abc import Callable

QUERY_FILTERS: list[Callable] = []
LIST_FILTERS: list[Callable] = []


def query_filter(fn: Callable) -> Callable:
    QUERY_FILTERS.append(fn)
    return fn


def list_filter(fn: Callable) -> Callable:
    LIST_FILTERS.append(fn)
    return fn


def apply_query(query, params: dict):
    for fn in QUERY_FILTERS:
        query = fn(query, params)
    return query


def apply_list(places: list, params: dict) -> list:
    for fn in LIST_FILTERS:
        places = fn(places, params)
    return places


def flag(params: dict, name: str) -> bool:
    return params.get(name, "").lower() in ("1", "true", "yes")


def number(params: dict, name: str) -> int | None:
    value = params.get(name, "")
    return int(value) if value.isascii() and value.isdigit() and len(value) <= 6 else None
