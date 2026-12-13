from app import filters
from app.models import Place


def test_registered_filters_narrow_places_and_search(client, monkeypatch):
    monkeypatch.setattr(filters, "QUERY_FILTERS", [])
    monkeypatch.setattr(filters, "LIST_FILTERS", [])

    @filters.query_filter
    def max_guests(query, params):
        n = filters.number(params, "guests")
        return query.where(Place.max_guests >= n) if n else query

    @filters.list_filter
    def only_cheap(places, params):
        return [p for p in places if p.price <= 40] if filters.flag(params, "cheap") else places

    everything = client.get("/api/places").json()
    big = client.get("/api/places", params={"guests": "6"}).json()
    assert big and len(big) < len(everything) and all(p["max_guests"] >= 6 for p in big)
    cheap = client.get("/api/places", params={"cheap": "1"}).json()
    assert cheap and all(p["price"] <= 40 for p in cheap)
    found = client.get("/api/search", params={"q": "latakia", "cheap": "1"}).json()["places"]
    assert all(p["price"] <= 40 for p in found)
