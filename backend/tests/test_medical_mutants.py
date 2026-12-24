"""Tests that close the gaps found by the mutation check of medical_trips.py."""

from datetime import timedelta

import pytest

from app import ratelimit
from app.clock import syria_today
from app.db import SessionLocal
from app.features import medical_trips
from app.features.calendar import BlockedDate
from app.features.services.models import ServiceListing
from app.locations import approx_location
from app.models import BookingRecord
from tests.helpers import account, admin, sign_in
from tests.test_medical_edges import add_clinic, clear_stays, good_plan, new_place, plan, request, soon, weekday


@pytest.fixture
def hama(client):
    """A clinic in Hama, no other stays there; a host is signed in."""
    admin(client)
    clinic = add_clinic(client, nights=4)
    clear_stays("hama")
    account(client, "host@example.com")
    return clinic


def offered(client, clinic, start, **extra):
    return [s["id"] for s in good_plan(client, clinic, start, **extra)["stays"]]


def book(place, check_in, check_out, status="accepted"):
    with SessionLocal() as db:
        db.add(BookingRecord(reference=f"T-{place[-6:]}-{check_in}-{status}", place_id=place, check_in=check_in, check_out=check_out,
                             guests=1, pay_method="card", transaction_number="", total=1, pay_now=0.1, status=status))
        db.commit()


def test_a_place_for_exactly_that_many_people_is_offered(client, hama):
    place = new_place(client, max_guests=2)
    assert offered(client, hama, weekday(0)) == [place]


def test_bookings_that_only_touch_or_are_not_accepted_do_not_block(client, hama):
    start = weekday(0)
    place = new_place(client)
    book(place, start - timedelta(days=2), start)
    book(place, start + timedelta(days=4), start + timedelta(days=6))
    for status in ("requested", "pending", "declined", "cancelled"):
        book(place, start, start + timedelta(days=4), status)
    assert offered(client, hama, start) == [place]


def test_one_place_being_taken_does_not_hide_the_others(client, hama):
    start = weekday(0)
    taken, blocked, free = new_place(client), new_place(client), new_place(client)
    book(taken, start, start + timedelta(days=4))
    with SessionLocal() as db:
        db.add(BlockedDate(place_id=blocked, day=start))
        db.commit()
    assert offered(client, hama, start) == [free]


def test_the_nearest_stays_come_first_and_a_chosen_far_one_replaces_the_third(client, hama, monkeypatch):
    places = [new_place(client) for _ in range(4)]
    with SessionLocal() as db:
        clinic = db.get(medical_trips.MedicalClinic, hama)
        lat, lng = approx_location(clinic.id, clinic.city, clinic.area)
    spots = {place: (lat + 0.01 * (n + 1), lng) for n, place in enumerate(places)}
    monkeypatch.setattr("app.models.approx_location", lambda pid, city, where=None: spots[pid])
    assert offered(client, hama, weekday(0)) == places[:3]
    assert offered(client, hama, weekday(0), stay_id=places[3]) == [*places[:2], places[3]]


def drivers(client, *specs):
    """The only live drivers: one per (price, seats)."""
    ids = []
    for n, (price, seats) in enumerate(specs):
        account(client, f"driver{n}@example.com")
        body = {"city": "hama", "vehicle": "sedan", "make_model": "Kia", "seats": seats,
                "airport_prices": {"damascus": price}, "in_city_price": price}
        response = client.post("/api/provider/transport", json=body)
        assert response.status_code == 201, response.text
        ids.append(response.json()["id"])
    with SessionLocal() as db:
        db.query(ServiceListing).filter(ServiceListing.service == "transport").update({"status": "hidden"})
        db.query(ServiceListing).filter(ServiceListing.id.in_(ids)).update({"status": "live"})
        db.commit()
    return ids


def test_each_ride_uses_the_chosen_driver_and_only_cars_with_enough_seats(client, hama):
    small, a, b, c, d = drivers(client, (5, 1), (10, 4), (20, 4), (30, 4), (40, 4))
    start = weekday(0)
    p = good_plan(client, hama, start, airport="damascus")
    assert p["selected"]["arrival_driver"] == a and small not in [x["id"] for x in p["arrival_rides"]]
    p = good_plan(client, hama, start, airport="damascus", arrival_driver=b, departure_driver=d, shuttle_driver=c)
    assert [x["id"] for x in p["departure_rides"]] == [a, b, d]
    visits = len([r for r in p["schedule"] if r["kind"] == "visit"])
    assert (p["cost"]["arrival"], p["cost"]["departure"], p["cost"]["shuttle"]) == (20, 40, 30 * 2 * visits)


def test_rides_nobody_drives_are_reported(client, hama):
    drivers(client)
    p = good_plan(client, hama, weekday(0), airport="damascus")
    assert [m for m in p["missing"] if m != "stay"] == ["arrival", "departure", "shuttle"]


def test_yesterday_is_refused_even_with_no_stay_to_price(client, hama):
    assert plan(client, hama, soon(-1)).json()["detail"] == "past_date"


def test_thirty_people_are_accepted(client, hama):
    assert plan(client, hama, weekday(0), guests=30).status_code == 200


def test_the_catalogue_shows_the_lowest_price_and_shortest_stay(client):
    admin(client)
    add_clinic(client, price=100, nights=2, visits=(1,))
    add_clinic(client, price=5000, nights=30)
    lasik = next(p for p in client.get("/api/medical/procedures").json() if p["key"] == "lasik")
    assert (lasik["from_price"], lasik["nights"]) == (100, 2)


@pytest.fixture
def patient(client):
    admin(client)
    clinic = add_clinic(client, city="damascus")
    account(client, "patient@example.com", role="guest")
    return clinic


def make(client, clinic, start):
    response = request(client, clinic, start)
    assert response.status_code == 201, response.text
    return response.json()["reference"]


def set_trip(reference, **values):
    with SessionLocal() as db:
        row = db.get(medical_trips.MedicalTrip, reference)
        for key, value in values.items():
            setattr(row, key, value)
        db.commit()


def cancel(client, reference):
    return client.post(f"/api/medical/trips/{reference}/cancel").json()


def decide(client, reference, status):
    return client.post(f"/api/admin/medical/trips/{reference}", json={"status": status}).json()


@pytest.mark.parametrize("status, result", [("confirmed", "cancelled"), ("declined", "not_pending")])
def test_cancelling_an_answered_request(client, patient, status, result):
    reference = make(client, patient, weekday(0))
    set_trip(reference, status=status)
    answer = cancel(client, reference)
    assert answer.get("status", answer.get("detail")) == result


def test_on_the_start_day_a_trip_can_still_be_confirmed_and_cancelled(client, patient):
    reference = make(client, patient, weekday(0))
    set_trip(reference, start_date=syria_today())
    sign_in(client, "admin@example.com")
    assert decide(client, reference, "confirmed")["status"] == "confirmed"
    sign_in(client, "patient@example.com")
    assert cancel(client, reference)["status"] == "cancelled"


def stale(monkeypatch, status):
    """The other side changes the status just after the trip is read."""
    real = medical_trips._find

    def find(db, reference):
        trip = real(db, reference)
        set_trip(reference, status=status)
        return trip

    monkeypatch.setattr(medical_trips, "_find", find)


@pytest.mark.parametrize("other", ["confirmed", "declined"])
def test_a_second_admin_answer_does_not_overwrite_the_first(client, patient, monkeypatch, other):
    reference = make(client, patient, weekday(0))
    sign_in(client, "admin@example.com")
    stale(monkeypatch, other)
    assert decide(client, reference, "declined" if other == "confirmed" else "confirmed")["detail"] == "not_pending"


@pytest.mark.parametrize("other", ["declined", "cancelled"])
def test_a_late_cancel_does_not_overwrite_an_answer(client, patient, monkeypatch, other):
    reference = make(client, patient, weekday(0))
    stale(monkeypatch, other)
    assert cancel(client, reference)["detail"] == "not_pending"


def test_one_persons_waiting_requests_do_not_block_another(client, patient):
    for n in range(5):
        make(client, patient, soon(20 + n))
    account(client, "other@example.com", role="guest")
    make(client, patient, soon(30))


def test_past_requests_do_not_count_as_waiting(client, patient):
    for n in range(5):
        set_trip(make(client, patient, soon(20 + n)), start_date=syria_today() - timedelta(days=1))
    make(client, patient, soon(30))


def test_my_trips_are_newest_first(client, patient):
    first, second = make(client, patient, soon(20)), make(client, patient, soon(21))
    assert [t["reference"] for t in client.get("/api/medical/trips").json()] == [second, first]


def test_trip_requests_are_rate_limited(client, patient):
    for _ in range(30):
        ratelimit.allow("medical_trip:ip", "testclient", 30, 86400)
    assert request(client, patient, weekday(0)).status_code == 429


OFFER = {"key": "lasik", "price": 500, "nights": 3, "visit_days": [1, 2]}


@pytest.mark.parametrize("change", [{"procedures": [{**OFFER, "visit_days": [0]}]}, {"procedures": [{**OFFER, "price": 0}]},
                                    {"procedures": [OFFER, OFFER]}, {"name": {"en": "  "}}])
def test_bad_clinics_are_refused(client, change):
    admin(client)
    body = {"name": {"en": "Clinic"}, "city": "homs", "procedures": [OFFER], **change}
    assert client.post("/api/admin/medical/clinics", json=body).status_code == 422


def test_repeated_visit_days_are_kept_once(client):
    admin(client)
    body = {"name": {"en": "Clinic"}, "city": "homs", "procedures": [{**OFFER, "visit_days": [2, 1, 2]}]}
    assert client.post("/api/admin/medical/clinics", json=body).json()["procedures"][0]["visit_days"] == [1, 2]
