"""Search filters from the filters panel: guests, max_price and amenities.

They run for /api/places and /api/search (see app/filters.py). Empty or
malformed values are ignored, so the search simply isn't narrowed.
"""

from ..filters import list_filter, number, query_filter
from ..models import Place


@query_filter
def enough_beds(query, params):
    """guests=n: places that sleep at least n."""
    n = number(params, "guests")
    return query.where(Place.max_guests >= n) if n else query


@query_filter
def within_budget(query, params):
    """max_price=n: places costing at most n dollars a night."""
    n = number(params, "max_price")
    return query.where(Place.price <= n) if n else query


@list_filter
def with_amenities(places, params):
    """amenities=solar,wifi: places that have every listed amenity."""
    wanted = {a.strip() for a in params.get("amenities", "").split(",") if a.strip()}
    if not wanted:
        return places
    return [p for p in places if wanted <= set(p.amenities or [])]
