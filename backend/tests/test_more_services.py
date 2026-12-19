"""Transport, tourist guides and the trip planner."""

from datetime import timedelta

from app.clock import syria_today
from tests.helpers import account, sign_in

DRIVER = {"vehicle": "sedan", "make_model": "Kia Rio", "seats": 4, "languages": ["ar", "en"],
          "airport_prices": {"damascus": 25}, "city_prices": {"homs": 60}, "in_city_price": 6}
GUIDE = {"languages": ["ar", "en"], "specialties": ["old_cities"], "cities": ["palmyra"], "half_day_price": 40,
         "max_group": 10, "licensed": True, "years": 8}


def day(n):
    return str(syria_today() + timedelta(days=n))


def listing(service, attributes, city="damascus", price=None, owner=None):
    """Add a live listing straight to the database (providers add these later through their pages)."""
    from app.db import SessionLocal
    from app.features.services.models import ServiceListing
    from app.features.services.registry import validate_attributes

    import secrets
    with SessionLocal() as db:
        row = ServiceListing(id=f"{service}-{secrets.token_hex(3)}", service=service, title={"en": "Test"}, city=city,
                             price=price, status="live", owner_id=owner, attributes=validate_attributes(service, attributes))
        db.add(row)
        db.commit()
        return row.id


def host_id(client):
    return client.get("/api/auth/me").json()["id"]


# Transport


def test_example_drivers_and_guides_in_a_new_database(client):
    drivers = client.get("/api/transport").json()
    guides = client.get("/api/guides").json()
    assert len(drivers) >= 10 and len(guides) >= 8
    assert all(set(d["title"]) == {"en", "ar", "fr", "de"} for d in drivers + guides)


def test_rides_go_both_ways_on_a_drivers_routes(client):
    driver = listing("transport", DRIVER)
    to_city = client.get("/api/transport", params={"start": "airport_damascus", "end": "damascus"}).json()
    back = client.get("/api/transport", params={"start": "damascus", "end": "airport_damascus"}).json()
    assert next(d for d in to_city if d["id"] == driver)["ride_price"] == 25
    assert next(d for d in back if d["id"] == driver)["ride_price"] == 25
    homs = client.get("/api/transport", params={"start": "homs", "end": "damascus"}).json()
    assert next(d for d in homs if d["id"] == driver)["ride_price"] == 60
    # Not a route of this driver: Homs to Aleppo.
    assert driver not in [d["id"] for d in client.get("/api/transport", params={"start": "homs", "end": "aleppo"}).json()]
    prices = [d["ride_price"] for d in to_city]
    assert prices == sorted(prices)


def test_ride_quote_and_booking(client):
    driver = listing("transport", DRIVER)
    ride = {"driver_id": driver, "date": day(5), "time": "23:40", "start": "airport_damascus", "end": "damascus",
            "passengers": 3, "flight": "RB 442"}
    quote = client.post("/api/transport/quote", json=ride).json()
    assert quote == {"price": 25, "total": 25, "pay_now": 2.5, "pay_on_ride": 22.5}
    account(client, "guest@example.com", role="guest")
    booked = client.post("/api/transport/bookings", json={**ride, "pay_method": "card", "total": 1})
    assert booked.status_code == 201 and booked.json()["total"] == 25  # the server's price, not the browser's


def test_ride_errors(client):
    driver = listing("transport", DRIVER)
    base = {"driver_id": driver, "date": day(5), "start": "airport_damascus", "end": "damascus"}
    assert client.post("/api/transport/quote", json={**base, "passengers": 5}).json()["detail"] == "too_many_passengers"
    assert client.post("/api/transport/quote", json={**base, "end": "aleppo"}).json()["detail"] == "no_route"
    assert client.post("/api/transport/quote", json={**base, "date": day(-1)}).json()["detail"] == "past_date"
    assert client.post("/api/transport/quote", json={**base, "time": "25:00"}).status_code == 422


def test_a_driver_can_accept_two_rides_on_one_day(client):
    account(client, "driver@example.com")
    driver = listing("transport", DRIVER, owner=host_id(client))
    account(client, "guest@example.com", role="guest")
    refs = []
    for time in ("08:00", "18:00"):
        ride = {"driver_id": driver, "date": day(5), "time": time, "start": "airport_damascus", "end": "damascus", "pay_method": "card"}
        refs.append(client.post("/api/transport/bookings", json=ride).json()["reference"])
    sign_in(client, "driver@example.com")
    for ref in refs:
        assert client.post(f"/api/services/requests/{ref}/accept").status_code == 200


# Guides


def test_guides_search_by_city_language_and_group(client):
    guide = listing("guides", GUIDE, price=70)
    in_palmyra = [g["id"] for g in client.get("/api/guides", params={"city": "palmyra"}).json()]
    assert guide in in_palmyra
    assert guide not in [g["id"] for g in client.get("/api/guides", params={"city": "aleppo"}).json()]
    assert guide not in [g["id"] for g in client.get("/api/guides", params={"language": "de"}).json()]
    assert guide not in [g["id"] for g in client.get("/api/guides", params={"people": 11}).json()]


def test_tour_quote_and_a_guide_holds_the_day(client):
    account(client, "guide@example.com")
    guide = listing("guides", GUIDE, price=70, owner=host_id(client))
    tour = {"guide_id": guide, "date": day(6), "length": "half", "people": 4}
    assert client.post("/api/guides/quote", json=tour).json()["total"] == 40
    assert client.post("/api/guides/quote", json={**tour, "length": "full"}).json()["total"] == 70
    assert client.post("/api/guides/quote", json={**tour, "city": "aleppo"}).json()["detail"] == "not_in_city"
    assert client.post("/api/guides/quote", json={**tour, "people": 11}).json()["detail"] == "group_too_big"
    account(client, "traveller@example.com", role="guest")
    ref = client.post("/api/guides/bookings", json={**tour, "pay_method": "card"}).json()["reference"]
    sign_in(client, "guide@example.com")
    assert client.post(f"/api/services/requests/{ref}/accept").status_code == 200
    assert client.post("/api/guides/quote", json=tour).json()["detail"] == "guide_busy"
    assert guide not in [g["id"] for g in client.get("/api/guides", params={"day": day(6)}).json()]
    assert guide in [g["id"] for g in client.get("/api/guides", params={"day": day(7)}).json()]


# Trip planner


def test_trip_plan_has_a_choice_for_each_part(client):
    params = {"city": "damascus", "start": day(10), "end": day(13), "guests": 2, "airport": "damascus", "guide": "full"}
    plan = client.get("/api/trip-plan", params=params).json()
    assert plan["nights"] == 3
    assert plan["stays"] and all(s["stay_nights"] == 3 for s in plan["stays"])
    assert plan["arrival_rides"] and plan["departure_rides"] and plan["cars"] == []
    assert plan["guides"] and plan["guide_day"] == day(11)
    assert all(g["tour_price"] == g["price"] for g in plan["guides"])


def test_trip_plan_with_a_driven_car_instead_of_rides(client):
    params = {"city": "damascus", "start": day(10), "end": day(12), "car": "driver", "airport": "damascus"}
    plan = client.get("/api/trip-plan", params=params).json()
    assert plan["cars"] and plan["arrival_rides"] == []
    car = plan["cars"][0]
    expected = 2 * car["price"] + 2 * car["driver_price"] + car["airport_fees"]["damascus"]
    assert car["rental_total"] == expected


def test_trip_plan_checks_dates(client):
    assert client.get("/api/trip-plan", params={"city": "damascus", "start": day(5), "end": day(5)}).status_code == 400
    assert client.get("/api/trip-plan", params={"city": "damascus", "start": day(-2), "end": day(1)}).status_code == 400


# Providers' own drivers and guides


def test_a_host_adds_edits_and_publishes_a_driver(client):
    account(client, "rides@example.com")
    body = {**DRIVER, "city": "damascus", "area": {"en": "Mezzeh"}}
    driver = client.post("/api/provider/transport", json=body).json()
    assert driver["status"] == "draft" and driver["title"]["en"] == "rides, Kia Rio"
    assert driver["id"] not in [d["id"] for d in client.get("/api/transport").json()]
    edited = client.patch(f"/api/provider/transport/{driver['id']}", json={**body, "in_city_price": 9}).json()
    assert edited["in_city_price"] == 9
    assert client.post(f"/api/provider/transport/{driver['id']}/publish").json()["status"] == "live"
    assert driver["id"] in [d["id"] for d in client.get("/api/transport").json()]
    assert [d["id"] for d in client.get("/api/provider/transport").json()] == [driver["id"]]
    assert client.delete(f"/api/provider/transport/{driver['id']}").status_code == 204


def test_a_host_adds_a_guide_and_others_cannot_touch_it(client):
    account(client, "lina@example.com")
    guide = client.post("/api/provider/guides", json={**GUIDE, "city": "aleppo", "price": 60}).json()
    assert guide["title"]["ar"] == "lina" and guide["price"] == 60
    assert client.post("/api/provider/guides", json={**GUIDE, "city": "aleppo", "price": 60, "languages": []}).status_code == 422
    account(client, "other@example.com")
    assert client.patch(f"/api/provider/guides/{guide['id']}", json={**GUIDE, "city": "aleppo", "price": 1}).status_code == 403
    assert client.post(f"/api/provider/guides/{guide['id']}/publish").status_code == 403


def test_guests_cannot_add_services(client):
    account(client, "guest@example.com", role="guest")
    assert client.post("/api/provider/guides", json={**GUIDE, "city": "aleppo", "price": 60}).status_code == 403


def test_a_guest_turns_on_hosting_and_can_still_book(client):
    account(client, "both@example.com", role="guest")
    assert client.post("/api/provider/guides", json={**GUIDE, "city": "aleppo", "price": 60}).status_code == 403
    assert client.post("/api/auth/become-host").json()["role"] == "host"
    assert client.get("/api/auth/me").json()["role"] == "host"
    assert client.post("/api/provider/guides", json={**GUIDE, "city": "aleppo", "price": 60}).status_code == 201
    stay = {"place_id": "courtyard-house", "check_in": day(30), "check_out": day(32), "guests": 2, "pay_method": "card"}
    assert client.post("/api/bookings", json=stay).status_code == 201


def test_becoming_a_host_needs_an_account(client):
    client.cookies.clear()
    assert client.post("/api/auth/become-host").status_code == 401


def test_stay_requests_say_when_they_were_sent_and_where(client):
    from tests.helpers import book, live_place

    account(client, "host2@example.com")
    place_id = live_place(client)
    account(client, "fam@example.com", role="guest")
    assert book(client, place_id).status_code == 201
    [trip] = client.get("/api/trips").json()
    assert trip["created_at"] and trip["city"]
