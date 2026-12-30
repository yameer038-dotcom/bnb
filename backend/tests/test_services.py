"""The services core (registry, generic listings and bookings) and car rental."""

from datetime import timedelta

from app.clock import syria_today
from tests.helpers import account, admin, book, live_place, sign_in

CAR = {
    "city": "hama", "price": 30, "make": "Kia", "model": "Rio", "category": "small", "seats": 5,
    "gearbox": "manual", "fuel": "petrol", "ac": True, "year": 2018, "deposit": 200,
    "driver_price": 20, "driver_languages": ["ar", "en"],
    "airport_fees": {"damascus": 15}, "stay_fee": 5,
    "area": {"en": "Al-Hader, Hama"},
}


def day(n):
    return str(syria_today() + timedelta(days=n))


def live_car(client, **changes):
    """Create and publish a car as the signed-in host."""
    response = client.post("/api/provider/cars", json={**CAR, **changes})
    assert response.status_code == 201, response.text
    car = response.json()
    assert car["status"] == "draft"
    assert client.post(f"/api/provider/cars/{car['id']}/publish").status_code == 200
    return car["id"]


def rent(client, car_id, start=7, days=3, **extra):
    body = {"car_id": car_id, "start": day(start), "end": day(start + days), "pay_method": "card", **extra}
    return client.post("/api/cars/bookings", json=body)


def provider_with_car(client, **changes):
    account(client, "host@example.com")
    return live_car(client, **changes)


# Registry


def test_registry_lists_services(client):
    services = client.get("/api/services").json()
    assert [s["key"] for s in services] == ["car_rental", "transport", "guides", "events", "restaurants", "trip_planner", "medical"]
    by_key = {s["key"]: s for s in services}
    assert by_key["car_rental"]["status"] == "live"
    assert by_key["car_rental"]["pattern"] == "days"
    assert {by_key[k]["status"] for k in ("transport", "guides", "trip_planner")} == {"live"}
    for service in services:
        assert set(service["name"]) == {"en", "ar", "fr", "de"}
        assert all(service["name"].values()) and service["icon"]


def test_attributes_are_checked_per_service():
    import pytest

    from app.features.services.registry import validate_attributes

    good = {k: CAR[k] for k in ("make", "model", "category", "seats", "gearbox", "fuel", "ac", "year")}
    assert validate_attributes("car_rental", good)["category"] == "small"
    for bad in ({**good, "category": "tank"}, {**good, "seats": 0}, {**good, "gearbox": "cvt"}):
        with pytest.raises(ValueError):
            validate_attributes("car_rental", bad)
    with pytest.raises(ValueError):
        validate_attributes("guides", good)  # not live yet


# Example cars


def test_example_cars_in_a_new_database(client):
    cars = client.get("/api/cars").json()
    assert 25 <= len(cars) <= 40
    assert {c["city"] for c in cars} == {"damascus", "aleppo", "latakia", "tartus", "homs"}
    assert len({c["provider_name"] for c in cars}) == 4
    ranges = {"small": (25, 35), "family": (35, 50), "suv": (50, 80), "van": (60, 90)}
    for car in cars:
        low, high = ranges.get(car["category"], (60, 150))
        assert low <= car["price"] <= high, car
        if car["driver_price"]:
            assert 15 <= car["driver_price"] <= 25
        assert all(10 <= fee <= 20 for fee in car["airport_fees"].values())
        assert set(car["title"]) == {"en", "ar", "fr", "de"}


def test_loading_example_cars_twice_adds_nothing(client):
    from app.db import SessionLocal
    from app.features.services.demo_cars import add_demo_cars

    with SessionLocal() as db:
        assert add_demo_cars(db) == 0


# Search


def test_search_filters(client):
    account(client, "host@example.com")
    small = live_car(client)
    suv = live_car(client, make="Kia", model="Sportage", category="suv", seats=7, gearbox="automatic", price=60,
                   driver_price=None, driver_languages=[], airport_fees={}, stay_fee=None)
    draft = client.post("/api/provider/cars", json=CAR).json()["id"]

    ids = lambda **params: [c["id"] for c in client.get("/api/cars", params={"city": "hama", **params}).json()]
    assert set(ids()) == {small, suv}  # not the draft
    assert draft not in ids()
    assert ids(category="suv") == [suv]
    assert ids(seats=6) == [suv]
    assert ids(gearbox="manual") == [small]
    assert ids(with_driver="1") == [small]
    assert ids(delivery="airport") == [small]
    assert ids(delivery="airport_damascus") == [small]
    assert ids(delivery="airport_aleppo") == []
    assert ids(delivery="stay") == [small]
    assert set(ids(delivery="pickup")) == {small, suv}
    assert client.get("/api/cars", params={"category": "tank"}).status_code == 422


def test_search_totals_with_dates(client):
    car_id = provider_with_car(client)
    params = {"city": "hama", "start": day(10), "end": day(13)}
    [car] = client.get("/api/cars", params=params).json()
    assert (car["rental_days"], car["rental_total"]) == (3, 90)
    [car] = client.get("/api/cars", params={**params, "with_driver": "1", "delivery": "airport_damascus"}).json()
    assert car["rental_total"] == 90 + 3 * 20 + 15
    [car] = client.get("/api/cars", params={"city": "hama"}).json()
    assert car["rental_total"] is None and car["id"] == car_id
    assert client.get("/api/cars", params={"start": day(-2), "end": day(1)}).json()["detail"] == "past_date"
    assert client.get("/api/cars", params={"start": day(5), "end": day(5)}).json()["detail"] == "bad_dates"


def test_booked_cars_are_left_out_for_overlapping_dates(client):
    car_id = provider_with_car(client)
    account(client, "guest@example.com", role="guest")
    reference = rent(client, car_id, start=10, days=3).json()["reference"]

    search = lambda start, end: [c["id"] for c in client.get("/api/cars", params={"city": "hama", "start": day(start), "end": day(end)}).json()]
    assert search(11, 12) == [car_id]  # only pending: still shown
    sign_in(client, "host@example.com")
    assert client.post(f"/api/services/requests/{reference}/accept").status_code == 200
    assert search(11, 12) == []
    assert search(8, 11) == []
    assert search(13, 15) == [car_id]  # returned that morning
    assert search(5, 10) == [car_id]
    taken = client.post("/api/cars/quote", json={"car_id": car_id, "start": day(12), "end": day(14)})
    assert (taken.status_code, taken.json()["detail"]) == (409, "dates_taken")


def test_suggestions_for_a_stay_page(client):
    params = {"city": "damascus", "start": day(20), "end": day(23), "limit": 3, "sort": "total"}
    cars = client.get("/api/cars", params=params).json()
    assert len(cars) == 3
    totals = [c["rental_total"] for c in cars]
    assert totals == sorted(totals) and all(t > 0 for t in totals)


def test_car_page(client):
    car_id = provider_with_car(client)
    car = client.get(f"/api/cars/{car_id}").json()
    assert (car["make"], car["model"], car["driver_languages"], car["deposit"]) == ("Kia", "Rio", ["ar", "en"], 200)
    assert car["title"]["en"] == "Kia Rio"
    assert client.get("/api/cars/nope").status_code == 404


# Quotes


def test_quote_with_driver_and_delivery(client):
    car_id = provider_with_car(client)
    body = {"car_id": car_id, "start": day(7), "end": day(11)}
    quote = client.post("/api/cars/quote", json=body).json()
    assert (quote["days"], quote["car_total"], quote["driver_total"], quote["delivery_fee"]) == (4, 120, 0, 0)
    assert (quote["total"], quote["pay_now"], quote["pay_on_pickup"], quote["deposit"]) == (120, 12, 108, 200)

    quote = client.post("/api/cars/quote", json={**body, "with_driver": True, "delivery": "airport_damascus"}).json()
    assert (quote["driver_total"], quote["delivery_fee"], quote["total"]) == (80, 15, 215)
    assert quote["pay_now"] == 21.5

    for changes, code in (({"delivery": "airport_aleppo"}, "no_delivery"), ({"delivery": "moon"}, None),
                          ({"start": day(-1)}, "past_date"), ({"end": day(7)}, "bad_dates"), ({"end": day(90)}, "too_long")):
        response = client.post("/api/cars/quote", json={**body, **changes})
        assert response.status_code in (400, 422)
        if code:
            assert response.json()["detail"] == code


def test_no_driver_when_not_offered(client):
    car_id = provider_with_car(client, driver_price=None, driver_languages=[])
    response = client.post("/api/cars/quote", json={"car_id": car_id, "start": day(7), "end": day(9), "with_driver": True})
    assert (response.status_code, response.json()["detail"]) == (400, "no_driver")


def test_booking_uses_the_server_price(client):
    car_id = provider_with_car(client)
    account(client, "guest@example.com", role="guest")
    response = rent(client, car_id, with_driver=True, total=1, pay_now=0)
    assert response.status_code == 201
    body = response.json()
    assert (body["total"], body["pay_now"], body["status"]) == (150, 15, "pending")
    [trip] = client.get("/api/services/trips").json()
    assert (trip["service"], trip["reference"], trip["listing_id"]) == ("car_rental", body["reference"], car_id)
    assert trip["details"]["with_driver"] is True and trip["place_name"]["en"] == "Kia Rio"
    assert client.get("/api/trips").json() == []  # stays stay separate


def test_wallet_booking_needs_a_transaction_number(client):
    car_id = provider_with_car(client)
    response = rent(client, car_id, pay_method="syriatel", transaction_number="abc")
    assert (response.status_code, response.json()["detail"]) == (400, "need_transaction")


# Booking rules


def test_wallet_payment_must_be_confirmed_before_accepting(client):
    car_id = provider_with_car(client)
    account(client, "guest@example.com", role="guest")
    reference = rent(client, car_id, pay_method="shamcash", transaction_number="12345").json()["reference"]
    admin(client)

    sign_in(client, "host@example.com")
    response = client.post(f"/api/services/requests/{reference}/accept")
    assert (response.status_code, response.json()["detail"]) == (400, "payment_not_confirmed")

    sign_in(client, "admin@example.com")
    [row] = [b for b in client.get("/api/admin/service-bookings").json() if b["reference"] == reference]
    assert (row["service"], row["payment_status"], row["transaction_number"]) == ("car_rental", "unpaid", "12345")
    assert client.get("/api/admin/service-bookings", params={"payment": "unpaid"}).json()[0]["reference"] == reference
    paid = client.post(f"/api/admin/service-bookings/{reference}/payment", json={"status": "confirmed"})
    assert paid.json()["payment_status"] == "confirmed"

    sign_in(client, "host@example.com")
    assert client.post(f"/api/services/requests/{reference}/accept").json()["status"] == "accepted"


def test_admin_only_for_payments(client):
    car_id = provider_with_car(client)
    account(client, "guest@example.com", role="guest")
    reference = rent(client, car_id, pay_method="mtn", transaction_number="999").json()["reference"]
    assert client.get("/api/admin/service-bookings").status_code == 403
    assert client.post(f"/api/admin/service-bookings/{reference}/payment", json={"status": "confirmed"}).status_code == 403


def test_only_the_owner_decides(client):
    car_id = provider_with_car(client)
    account(client, "guest@example.com", role="guest")
    reference = rent(client, car_id).json()["reference"]
    account(client, "other@example.com")
    assert client.get("/api/services/requests").json() == []
    for action in ("accept", "decline"):
        response = client.post(f"/api/services/requests/{reference}/{action}")
        assert (response.status_code, response.json()["detail"]) == (403, "not_yours")
    sign_in(client, "guest@example.com")
    assert client.post(f"/api/services/requests/{reference}/accept").status_code == 403  # guests are not hosts

    sign_in(client, "host@example.com")
    [request] = client.get("/api/services/requests").json()
    assert request["guest_name"] == "guest"
    assert client.post(f"/api/services/requests/{reference}/decline").json()["status"] == "declined"
    again = client.post(f"/api/services/requests/{reference}/accept")
    assert (again.status_code, again.json()["detail"]) == (409, "not_pending")


def test_cannot_accept_two_overlapping_rentals(client):
    car_id = provider_with_car(client)
    account(client, "guest@example.com", role="guest")
    first = rent(client, car_id, start=10, days=3).json()["reference"]
    second = rent(client, car_id, start=11, days=3).json()["reference"]
    sign_in(client, "host@example.com")
    assert client.post(f"/api/services/requests/{first}/accept").status_code == 200
    response = client.post(f"/api/services/requests/{second}/accept")
    assert (response.status_code, response.json()["detail"]) == (409, "dates_taken")


def test_cancellations(client):
    car_id = provider_with_car(client)
    account(client, "guest@example.com", role="guest")
    early = rent(client, car_id, start=20).json()["reference"]
    late = rent(client, car_id, start=3, days=2).json()["reference"]

    body = client.post(f"/api/services/trips/{early}/cancel").json()
    assert (body["status"], body["cancelled_by"], body["fee_refundable"]) == ("cancelled", "guest", True)
    assert client.post(f"/api/services/trips/{early}/cancel").json()["detail"] == "cannot_cancel"

    sign_in(client, "host@example.com")
    assert client.post(f"/api/services/requests/{late}/cancel").json()["detail"] == "cannot_cancel"  # still pending
    assert client.post(f"/api/services/requests/{late}/accept").status_code == 200
    account(client, "other@example.com", role="guest")
    assert client.post(f"/api/services/trips/{late}/cancel").json()["detail"] == "not_yours"
    sign_in(client, "guest@example.com")
    body = client.post(f"/api/services/trips/{late}/cancel").json()
    assert (body["status"], body["fee_refundable"]) == ("cancelled", False)


def test_provider_cancel_is_refundable(client):
    car_id = provider_with_car(client)
    account(client, "guest@example.com", role="guest")
    reference = rent(client, car_id, start=3).json()["reference"]
    sign_in(client, "host@example.com")
    client.post(f"/api/services/requests/{reference}/accept")
    body = client.post(f"/api/services/requests/{reference}/cancel").json()
    assert (body["status"], body["cancelled_by"], body["fee_refundable"]) == ("cancelled", "host", True)
    assert [c["id"] for c in client.get("/api/cars", params={"city": "hama", "start": day(3), "end": day(5)}).json()] == [car_id]


def test_phones_after_acceptance(client):
    car_id = provider_with_car(client)
    account(client, "guest@example.com", role="guest")
    reference = rent(client, car_id).json()["reference"]
    assert client.get("/api/services/handover").json() == []
    sign_in(client, "host@example.com")
    client.post(f"/api/services/requests/{reference}/accept")
    [contact] = client.get("/api/services/handover").json()
    assert (contact["reference"], contact["role"]) == (reference, "host")
    sign_in(client, "guest@example.com")
    [contact] = client.get("/api/services/handover").json()
    assert contact["role"] == "guest" and contact["phone"].startswith("+9639")


# Delivery to the guest's stay


def stay_and_car(client, stay_start=8, nights=5, city_car="hama"):
    account(client, "host@example.com")
    place_id = live_place(client)  # in Hama
    car_id = live_car(client, city=city_car)
    account(client, "guest@example.com", role="guest")
    stay = book(client, place_id, start_in_days=stay_start, nights=nights).json()["reference"]
    return car_id, stay


def stay_quote(client, car_id, stay, start=9, end=11):
    body = {"car_id": car_id, "start": day(start), "end": day(end), "delivery": "stay", "stay_reference": stay}
    return client.post("/api/cars/quote", json=body)


def test_delivery_to_my_stay(client):
    car_id, stay = stay_and_car(client)
    stays = client.get("/api/cars/my-stays", params={"start": day(9), "end": day(11)}).json()
    assert [s["reference"] for s in stays] == [stay]
    assert stays[0]["city"] == "hama" and stays[0]["place_name"]["en"] == "Test farm"
    assert client.get("/api/cars/my-stays", params={"start": day(30), "end": day(31)}).json() == []

    quote = stay_quote(client, car_id, stay).json()
    assert (quote["delivery_fee"], quote["total"]) == (5, 65)
    assert quote["delivery_address"]["city"] == "hama"

    reference = rent(client, car_id, start=9, days=2, delivery="stay", stay_reference=stay).json()["reference"]
    sign_in(client, "host@example.com")
    [request] = client.get("/api/services/requests").json()
    assert request["reference"] == reference
    assert request["details"]["delivery"] == "stay"
    assert request["details"]["delivery_address"]["city"] == "hama"


def test_delivery_to_a_stay_needs_the_guests_own_overlapping_stay(client):
    car_id, stay = stay_and_car(client)
    response = stay_quote(client, car_id, stay, start=20, end=22)
    assert (response.status_code, response.json()["detail"]) == (400, "stay_not_overlapping")
    response = stay_quote(client, car_id, None)
    assert (response.status_code, response.json()["detail"]) == (400, "need_stay")

    account(client, "other@example.com", role="guest")
    response = stay_quote(client, car_id, stay)
    assert (response.status_code, response.json()["detail"]) == (403, "not_yours")
    client.cookies.clear()
    response = stay_quote(client, car_id, stay)
    assert (response.status_code, response.json()["detail"]) == (401, "sign_in")

    sign_in(client, "guest@example.com")
    client.post(f"/api/trips/{stay}/cancel")
    response = stay_quote(client, car_id, stay)
    assert (response.status_code, response.json()["detail"]) == (400, "stay_not_active")


def test_delivery_to_a_stay_in_another_city(client):
    car_id, stay = stay_and_car(client, city_car="homs")
    response = stay_quote(client, car_id, stay)
    assert (response.status_code, response.json()["detail"]) == (400, "stay_other_city")


# Providers


def test_provider_owns_their_cars(client):
    car_id = provider_with_car(client)
    assert [c["id"] for c in client.get("/api/provider/cars").json()] == [car_id]
    account(client, "other@example.com")
    assert client.get("/api/provider/cars").json() == []
    for method, path in (("get", ""), ("patch", ""), ("delete", ""), ("post", "/publish")):
        kwargs = {"json": CAR} if method == "patch" else {}
        response = getattr(client, method)(f"/api/provider/cars/{car_id}{path}", **kwargs)
        assert (response.status_code, response.json()["detail"]) == (403, "not_yours")
    account(client, "guest@example.com", role="guest")
    assert client.post("/api/provider/cars", json=CAR).status_code == 403


def test_edit_and_delete(client):
    car_id = provider_with_car(client)
    car = client.patch(f"/api/provider/cars/{car_id}", json={**CAR, "price": 33, "title": {"en": "My Rio"}}).json()
    assert (car["price"], car["title"]["en"], car["status"]) == (33, "My Rio", "live")
    assert client.patch(f"/api/provider/cars/{car_id}", json={**CAR, "seats": 0}).status_code == 422
    assert client.post(f"/api/provider/cars/{car_id}/unpublish").json()["status"] == "draft"
    assert client.get(f"/api/cars/{car_id}").status_code == 404

    assert client.delete(f"/api/provider/cars/{car_id}").status_code == 204
    assert client.get("/api/provider/cars").json() == []

    booked = live_car(client)
    account(client, "guest@example.com", role="guest")
    rent(client, booked)
    sign_in(client, "host@example.com")
    assert client.delete(f"/api/provider/cars/{booked}").json()["detail"] == "has_bookings"


def test_publishing_needs_a_verified_phone(client):
    account(client, "host@example.com", verified=False)
    car_id = client.post("/api/provider/cars", json=CAR).json()["id"]
    response = client.post(f"/api/provider/cars/{car_id}/publish")
    assert (response.status_code, response.json()["detail"]) == (400, "phone_not_verified")
