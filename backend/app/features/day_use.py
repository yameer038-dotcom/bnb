"""Day use: a place offers a day visit (for example a farm with a pool) for one price.

A place offers day use when `day_use_price` is set; `day_start` and `day_end` are
its hours. A day-use booking is stored with check_out the day after its date, so
the usual overlap check (app/availability.py) finds conflicts both ways: with other
accepted day-use bookings that day and with accepted stays covering that date.
"""

from ..filters import flag, query_filter
from ..models import Place


def offers_day_use(place: Place) -> bool:
    return bool(place.day_use_price)


@query_filter
def day_use_filter(query, params: dict):
    """`day_use=1`: only places that offer day use."""
    if flag(params, "day_use"):
        query = query.where(Place.day_use_price.is_not(None), Place.day_use_price > 0)
    return query
