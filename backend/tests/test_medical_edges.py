"""Medical trips at the edges: year ends, Fridays, stay rules, every city and airport, the 10% fee, repeated requests."""

from datetime import date, timedelta
from decimal import ROUND_HALF_UP, Decimal

import pytest

from app.clock import syria_today
from app.data import CITIES
from tests.helpers import account, admin, sign_in

PHONE = "+963944123456"
AIRPORTS = ("damascus", "aleppo", "latakia")
FRIDAY = 4


def soon(days=20):
    return syria_today() + timedelta(days=days)


def weekday(day, after=20):
    """The first such weekday at least `after` days from today."""
    start = soon(after)
    return start + timedelta(days=(day - start.weekday()) % 7)


def next_date(month, day):
    """The next month/day that is still ahead."""
    found = date(syria_today().year, month, day)
    return found if found > syria_today() else found.replace(year=found.year + 1)


def add_clinic(client, city="hama", price=500, nights=4, visits=(1, 2), key="lasik"):
    """Add a clinic as the admin (who must be signed in)."""
    body = {"name": {"en": "Edge clinic"}, "city": city,
            "procedures": [{"key": key, "price": price, "nights": nights, "visit_days": list(visits)}]}
    response = client.post("/api/admin/medical/clinics", json=body)
    assert response.status_code == 201, response.text
    return response.json()["id"]


def plan(client, clinic_id, start, **extra):
    params = {"clinic_id": clinic_id, "procedure": "lasik", "start": str(start), "guests": 2, **extra}
    return client.get("/api/medical/plan", params=params)


def good_plan(client, clinic_id, start, **extra):
    """As a visitor: a host is not offered their own place (test_own_listings_left_out.py). Whoever was signed in still is after it."""
    signed_in = dict(client.cookies)
    client.cookies.clear()
    response = plan(client, clinic_id, start, **extra)
    client.cookies.update(signed_in)
    assert response.status_code == 200, response.text
    return response.json()


def request(client, clinic_id, start, **extra):
    body = {"clinic_id": clinic_id, "procedure": "lasik", "start": str(start), "guests": 2, "airport": "damascus",
            "phone": PHONE, **extra}
    return client.post("/api/medical/trips", json=body)


def clear_stays(city):
    """Hide the seeded places of a city, so a test controls which stays exist."""
    from app.db import SessionLocal
    from app.models import Place

    with SessionLocal() as db:
        db.query(Place).filter(Place.city == city).update({"status": "hidden"})
        db.commit()


def new_place(client, city="hama", price=50, **extra):
    """Publish a place as the signed-in host."""
    body = {"type": "farm", "city": city, "name": {"en": "Edge farm"}, "price": price, "max_guests": 6, **extra}
    response = client.post("/api/host/places", json=body)
    assert response.status_code == 201, response.text
    place = response.json()["id"]
    assert client.post(f"/api/host/places/{place}/publish").status_code == 200
    return place


def block(client, place, *dates):
    response = client.post(f"/api/host/places/{place}/block", json={"dates": [str(d) for d in dates]})
    assert response.status_code == 204, response.text


def visit_days(p):
    return [date.fromisoformat(r["date"]) for r in p["schedule"] if r["kind"] == "visit"]


def check_schedule(p, start, visits):
    days = [date.fromisoformat(r["date"]) for r in p["schedule"]]
    assert days == [start + timedelta(days=i) for i in range(p["nights"] + 1)]
    assert date.fromisoformat(p["end"]) == days[-1]
    assert [r["kind"] for r in p["schedule"]][0] == "arrive" and p["schedule"][-1]["kind"] == "depart"
    seen = visit_days(p)
    assert len(seen) == len(set(seen)) == visits
    assert all(v.weekday() != FRIDAY and start < v < days[-1] for v in seen)


# Year boundaries and Fridays


@pytest.mark.parametrize("month, day", [(12, 28), (12, 30), (12, 31), (1, 1)])
def test_a_trip_across_the_new_year(client, month, day):
    admin(client)
    clinic = add_clinic(client, nights=6, visits=(1, 2, 5))
    start = next_date(month, day)
    p = good_plan(client, clinic, start)
    check_schedule(p, start, 3)
    stay = p["stays"][0]
    quote = client.post("/api/quotes", json={"place_id": stay["id"], "check_in": p["start"], "check_out": p["end"], "guests": 2})
    assert quote.status_code == 200, quote.text
    assert p["cost"]["stay"] == quote.json()["total"] and quote.json()["nights"] == p["nights"]


@pytest.mark.parametrize("start, offsets, expected", [
    # Thursday 31 December 2026: the first visit would be Friday 1 January.
    (date(2026, 12, 31), [1, 2], [date(2027, 1, 2), date(2027, 1, 3)]),
    # Leap day.
    (date(2028, 2, 28), [1, 2], [date(2028, 2, 29), date(2028, 3, 1)]),
    # Two Fridays in a long stay, offsets given out of order.
    (date(2027, 1, 7), [8, 1], [date(2027, 1, 9), date(2027, 1, 16)]),
    (date(2027, 1, 7), [], []),
])
def test_visit_dates_on_fixed_calendars(client, start, offsets, expected):
    from app.features.medical_trips import visit_dates

    assert visit_dates(start, offsets) == expected


@pytest.mark.parametrize("arrival", range(7))
def test_every_arrival_weekday_with_a_visit_every_day(client, arrival):
    """The longest allowed list of visits: each moved one pushes the rest, and the stay grows to hold them."""
    admin(client)
    clinic = add_clinic(client, nights=31, visits=range(1, 31))
    start = weekday(arrival)
    p = good_plan(client, clinic, start)
    check_schedule(p, start, 30)
    assert p["nights"] == max(31, (visit_days(p)[-1] - start).days + 1)


def test_a_friday_visit_lengthens_the_stay_and_its_price(client):
    admin(client)
    clinic = add_clinic(client, nights=2, visits=(1,))
    start = weekday(3)  # Thursday: the only visit would be on Friday
    p = good_plan(client, clinic, start)
    assert p["nights"] == 3 and visit_days(p) == [start + timedelta(days=2)]
    assert p["stays"][0]["stay_nights"] == 3


@pytest.mark.parametrize("arrival", [FRIDAY, 0])
def test_arrival_day_may_be_a_friday(client, arrival):
    admin(client)
    clinic = add_clinic(client, nights=4)
    start = weekday(arrival)
    check_schedule(good_plan(client, clinic, start), start, 2)


def test_the_last_day_stays_within_the_booking_horizon(client):
    admin(client)
    clinic = add_clinic(client, nights=6, visits=(1,))
    horizon = soon(730)
    last = good_plan(client, clinic, horizon - timedelta(days=6))
    assert last["end"] == str(horizon)
    assert plan(client, clinic, horizon - timedelta(days=5)).json()["detail"] == "too_far_ahead"


def test_today_can_be_planned_and_yesterday_cannot(client):
    admin(client)
    clinic = add_clinic(client)
    assert plan(client, clinic, soon(0)).status_code == 200
    assert plan(client, clinic, soon(-1)).json()["detail"] == "past_date"


# min_nights and blocked dates


@pytest.fixture
def hama(client):
    """A clinic in Hama and a host there with no other stays in the city. The host is signed in."""
    admin(client)
    clinic = add_clinic(client, nights=4)
    clear_stays("hama")
    account(client, "host@example.com")
    return clinic


@pytest.mark.parametrize("over, offered", [(-1, True), (0, True), (1, False)])
def test_min_nights(client, hama, over, offered):
    start = weekday(0)  # Monday: no visit falls on a Friday, so four nights
    place = new_place(client, min_nights=4 + over)
    p = good_plan(client, hama, start)
    assert p["nights"] == 4
    assert [s["id"] for s in p["stays"]] == ([place] if offered else [])
    assert ("stay" in p["missing"]) is not offered
    if not offered:
        assert p["cost"]["stay"] == 0 and p["selected"]["stay_id"] is None
        assert plan(client, hama, start, stay_id=place).json()["detail"] == "stay_not_available"


def test_min_nights_is_met_by_a_friday_extension(client, hama):
    admin(client, "second@example.com")
    short = add_clinic(client, nights=3, visits=(1, 2))
    sign_in(client, "host@example.com")
    place = new_place(client, min_nights=4)
    assert good_plan(client, short, weekday(0))["stays"] == []  # Monday: three nights
    p = good_plan(client, short, weekday(3))  # Thursday: the visits move to Saturday and Sunday
    assert p["nights"] == 4 and [s["id"] for s in p["stays"]] == [place]


@pytest.mark.parametrize("offset, offered", [(-1, True), (0, False), (2, False), (3, False), (4, True)])
def test_blocked_dates(client, hama, offset, offered):
    """Four nights: the nights 0 to 3 matter; the day before and the departure day do not."""
    start = weekday(0)
    place = new_place(client)
    block(client, place, start + timedelta(days=offset))
    p = good_plan(client, hama, start)
    assert [s["id"] for s in p["stays"]] == ([place] if offered else [])
    assert ("stay" in p["missing"]) is not offered


def test_a_blocked_new_years_night(client, hama):
    start = next_date(12, 29)
    place = new_place(client)
    block(client, place, date(start.year + 1, 1, 1))
    assert good_plan(client, hama, start)["stays"] == []
    assert plan(client, hama, start, stay_id=place).json()["detail"] == "stay_not_available"


def test_a_stay_blocked_after_planning_cannot_be_requested(client, hama):
    start = weekday(0)
    place = new_place(client)
    assert good_plan(client, hama, start, stay_id=place)["selected"]["stay_id"] == place
    block(client, place, start + timedelta(days=1))
    response = request(client, hama, start, stay_id=place)
    assert response.status_code == 409 and response.json()["detail"] == "stay_not_available"
    assert client.get("/api/medical/trips").json() == []


# Every clinic city and airport


@pytest.mark.parametrize("city", list(CITIES))
def test_every_clinic_city_with_every_airport(client, city):
    admin(client)
    clinic = add_clinic(client, city=city)
    start = weekday(0)
    for airport in ("", *AIRPORTS):
        p = good_plan(client, clinic, start, airport=airport)
        routes = {"shuttle": (city, city)}
        if airport:
            routes |= {"arrival": (f"airport_{airport}", city), "departure": (city, f"airport_{airport}")}
        else:
            assert p["arrival_rides"] == p["departure_rides"] == [] and p["cost"]["arrival"] == p["cost"]["departure"] == 0
        for part, (a, b) in routes.items():
            drivers = client.get("/api/transport", params={"start": a, "end": b, "passengers": 2}).json()
            where = (city, airport, part)
            assert [d["id"] for d in p[f"{part}_rides"]] == [d["id"] for d in drivers[:3]], where
            times = 2 * len(visit_days(p)) if part == "shuttle" else 1
            assert p["cost"][part] == (drivers[0]["ride_price"] * times if drivers else 0), where
            assert (part in p["missing"]) is (not drivers), where
        assert all(s["city"] == city for s in p["stays"]), (city, airport)
        assert ("stay" in p["missing"]) is (not p["stays"]), (city, airport)


def test_an_airport_that_does_not_exist_is_refused(client):
    admin(client)
    clinic = add_clinic(client)
    for airport in ("homs", "Damascus", "airport_damascus"):
        assert plan(client, clinic, soon(), airport=airport).status_code == 422


def test_no_visits_means_no_shuttle_is_missing(client):
    """A one-night procedure can have no visit days, so no clinic ride is booked and none can be missing."""
    admin(client)
    clinic = add_clinic(client, city="palmyra", nights=1, visits=())
    from app.db import SessionLocal
    from app.features.services.models import ServiceListing

    with SessionLocal() as db:  # no drivers at all
        db.query(ServiceListing).filter(ServiceListing.service == "transport").update({"status": "hidden"})
        db.commit()
    p = good_plan(client, clinic, weekday(0))
    assert visit_days(p) == [] and p["cost"]["shuttle"] == 0
    assert "shuttle" not in p["missing"]


# The 10% fee


def cents(value):
    return Decimal(str(value)).quantize(Decimal("0.01"), ROUND_HALF_UP)


@pytest.mark.parametrize("night, ride, treatment", [(1, 1, 1), (33, 7, 99_999), (19, 15, 450), (99_999, 999, 100_000)])
def test_the_fee_is_ten_percent_of_each_booking_and_never_of_the_treatment(client, night, ride, treatment):
    admin(client)
    clinic = add_clinic(client, price=treatment, nights=6, visits=(1, 2, 5))
    clear_stays("hama")
    account(client, "host@example.com")
    new_place(client, price=night)
    body = {"city": "hama", "vehicle": "sedan", "make_model": "Kia", "seats": 4,
            "airport_prices": {"damascus": ride}, "in_city_price": ride}
    from app.db import SessionLocal
    from app.features.services.models import ServiceListing

    added = client.post("/api/provider/transport", json=body)
    assert added.status_code == 201, added.text
    with SessionLocal() as db:  # this driver is the only one
        db.query(ServiceListing).filter(ServiceListing.service == "transport").update({"status": "hidden"})
        db.query(ServiceListing).filter(ServiceListing.id == added.json()["id"]).update({"status": "live"})
        db.commit()

    start = weekday(0)
    p = good_plan(client, clinic, start, airport="damascus")
    cost = p["cost"]
    stay = night * p["nights"]
    rides = 2 + 2 * len(visit_days(p))  # airport both ways, then there and back for each visit
    assert (cost["stay"], cost["arrival"], cost["departure"], cost["shuttle"]) == (stay, ride, ride, ride * (rides - 2))
    assert cents(cost["total"]) == treatment + stay + ride * rides
    assert cents(cost["pay_now"]) == cents(Decimal(stay) / 10) + cents(Decimal(ride) / 10) * rides
    assert cents(cost["pay_now"]) + cents(cost["pay_later"]) == cents(cost["total"])
    for value in cost.values():  # never more than two decimals
        assert Decimal(str(value)) == cents(value), cost
    # The same fee as the separate bookings would ask for.
    stay_quote = client.post("/api/quotes", json={"place_id": p["selected"]["stay_id"], "check_in": p["start"],
                                                 "check_out": p["end"], "guests": 2}).json()
    ride_quote = client.post("/api/transport/quote", json={"driver_id": added.json()["id"], "date": p["start"],
                                                           "start": "airport_damascus", "end": "hama", "passengers": 2}).json()
    assert cents(cost["pay_now"]) == cents(stay_quote["pay_now"]) + cents(ride_quote["pay_now"]) * rides


# Repeated requests


@pytest.fixture
def patient(client):
    """A clinic in Damascus and a signed-in guest."""
    admin(client)
    clinic = add_clinic(client, city="damascus")
    account(client, "patient@example.com", role="guest")
    return clinic


def saved(client, clinic, start, **extra):
    response = request(client, clinic, start, **extra)
    assert response.status_code == 201, response.text
    return response.json()["reference"]


def test_the_same_choice_written_differently_is_one_request(client, patient):
    start = weekday(0)
    first = saved(client, patient, start)
    selected = good_plan(client, patient, start, airport="damascus")["selected"]
    assert saved(client, patient, start, **selected) == first  # the defaults, named
    assert saved(client, patient, start, phone=f"  {PHONE}  ") == first
    assert len(client.get("/api/medical/trips").json()) == 1


def test_null_and_none_both_skip_and_are_one_request(client, patient):
    start = weekday(0)
    keys = ("stay_id", "arrival_driver", "departure_driver", "shuttle_driver")
    first = saved(client, patient, start, **{k: None for k in keys})
    assert saved(client, patient, start, **{k: "none" for k in keys}) == first


@pytest.mark.parametrize("change", [{"guests": 1}, {"airport": "aleppo"}, {"airport": ""}, {"stay_id": "none"},
                                    {"phone": "+963944123457"}, {"start": 1}])
def test_a_different_choice_is_another_request(client, patient, change):
    start = weekday(0)
    first = saved(client, patient, start)
    if "start" in change:
        start, change = start + timedelta(days=change["start"]), {}
    assert saved(client, patient, start, **change) != first
    assert len(client.get("/api/medical/trips").json()) == 2


def test_after_a_cancel_the_same_trip_can_be_requested_again(client, patient):
    start = weekday(0)
    first = saved(client, patient, start)
    assert client.post(f"/api/medical/trips/{first}/cancel").status_code == 200
    second = saved(client, patient, start)
    assert second != first and saved(client, patient, start) == second
    assert sorted(t["status"] for t in client.get("/api/medical/trips").json()) == ["cancelled", "requested"]


def test_two_people_asking_for_the_same_trip_get_one_each(client, patient):
    start = weekday(0)
    first = saved(client, patient, start)
    account(client, "other@example.com", role="guest")
    assert saved(client, patient, start) != first
    assert len(client.get("/api/medical/trips").json()) == 1
    sign_in(client, "patient@example.com")
    assert [t["reference"] for t in client.get("/api/medical/trips").json()] == [first]


@pytest.mark.parametrize("guests", [0, 31])
def test_a_request_for_too_few_or_too_many_people_saves_nothing(client, patient, guests):
    assert request(client, patient, weekday(0), guests=guests).status_code == 422
    assert client.get("/api/medical/trips").json() == []
