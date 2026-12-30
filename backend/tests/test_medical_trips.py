"""Medical trips: the plan (days, stays, rides, one total), requests, and the admin's side."""

from datetime import date, timedelta

from app.clock import syria_today
from tests.helpers import account, admin, sign_in

PHONE = "+963944123456"


def soon(days=20):
    return str(syria_today() + timedelta(days=days))


def clinic(client, procedure="dental_implants", city="damascus"):
    return client.get("/api/medical/clinics", params={"procedure": procedure, "city": city}).json()[0]


def plan(client, **extra):
    params = {"clinic_id": clinic(client)["id"], "procedure": "dental_implants", "start": soon(), "guests": 2,
              "airport": "damascus", **extra}
    return client.get("/api/medical/plan", params=params)


def request(client, **extra):
    body = {"clinic_id": clinic(client)["id"], "procedure": "dental_implants", "start": soon(), "guests": 2,
            "airport": "damascus", "phone": PHONE, **extra}
    return client.post("/api/medical/trips", json=body)


def test_procedures_and_clinics(client):
    procedures = client.get("/api/medical/procedures").json()
    assert {p["key"] for p in procedures} == {"dental_exam", "dental_implants", "dental_veneers", "teeth_whitening", "lasik",
                                              "hair_transplant", "health_checkup"}
    for p in procedures:
        assert p["clinics"] >= 1 and p["from_price"] > 0 and p["nights"] >= 1 and set(p["name"]) == {"en", "ar", "fr", "de"}
    found = client.get("/api/medical/clinics", params={"procedure": "lasik"}).json()
    assert found and all("lasik" in [x["key"] for x in c["procedures"]] for c in found)


def test_the_plan_has_days_stays_rides_and_one_total(client):
    p = plan(client).json()
    days = [row["date"] for row in p["schedule"]]
    assert days[0] == p["start"] and days[-1] == p["end"] and len(days) == p["nights"] + 1
    assert p["schedule"][0]["kind"] == "arrive" and p["schedule"][-1]["kind"] == "depart"
    visits = [row for row in p["schedule"] if row["kind"] == "visit"]
    assert len(visits) == len(p["procedure"]["visit_days"])
    assert all(date.fromisoformat(v["date"]).weekday() != 4 for v in visits)  # no Fridays
    assert 1 <= len(p["stays"]) <= 3
    assert [s["distance_km"] for s in p["stays"]] == sorted(s["distance_km"] for s in p["stays"])
    assert p["selected"]["stay_id"] == p["stays"][0]["id"] and p["missing"] == []
    c = p["cost"]
    assert c["treatment"] == p["procedure"]["price"] and c["stay"] == p["stays"][0]["stay_total"]
    assert c["shuttle"] == p["shuttle_rides"][0]["ride_price"] * 2 * len(visits)
    assert c["total"] == round(c["treatment"] + c["stay"] + c["arrival"] + c["departure"] + c["shuttle"], 2)
    assert c["pay_now"] == round((c["total"] - c["treatment"]) * 0.1, 2)
    assert c["pay_later"] == round(c["total"] - c["pay_now"], 2)


def test_friday_visits_move(client):
    for offset in range(20, 27):  # every weekday as arrival day
        p = plan(client, start=soon(offset)).json()
        visits = [date.fromisoformat(r["date"]) for r in p["schedule"] if r["kind"] == "visit"]
        assert len(set(visits)) == len(p["procedure"]["visit_days"])
        assert all(v.weekday() != 4 and v < date.fromisoformat(p["end"]) for v in visits)


def test_parts_can_be_skipped_and_the_airport_may_be_another_city(client):
    p = plan(client, stay_id="none", arrival_driver="none", departure_driver="none", shuttle_driver="none").json()
    assert p["selected"] == {"stay_id": None, "arrival_driver": None, "departure_driver": None, "shuttle_driver": None}
    assert p["cost"]["total"] == p["cost"]["treatment"] and p["cost"]["pay_now"] == 0 and p["missing"] == []
    p = plan(client, airport="").json()
    assert p["arrival_rides"] == [] and p["cost"]["arrival"] == 0 and p["missing"] == []
    aleppo = clinic(client, "lasik", "aleppo")
    p = client.get("/api/medical/plan", params={"clinic_id": aleppo["id"], "procedure": "lasik", "start": soon(),
                                                "guests": 1, "airport": "damascus"}).json()
    assert p["arrival_rides"] and p["departure_rides"] and p["cost"]["arrival"] > 0


def test_every_airport_reaches_every_demo_clinic(client):
    for c in client.get("/api/medical/clinics").json():
        for airport in ("damascus", "aleppo", "latakia"):
            p = client.get("/api/medical/plan", params={"clinic_id": c["id"], "procedure": c["procedures"][0]["key"],
                                                        "start": soon(), "guests": 2, "airport": airport}).json()
            assert p["missing"] == [], (c["id"], airport, p["missing"])


def test_bad_choices_are_refused(client):
    assert plan(client, clinic_id="nope").json()["detail"] == "clinic_not_found"
    assert plan(client, procedure="lasik", clinic_id=clinic(client)["id"]).json()["detail"] == "procedure_not_offered"
    assert plan(client, start=soon(-1)).json()["detail"] == "past_date"
    assert plan(client, stay_id="nope").json()["detail"] == "stay_not_available"
    assert plan(client, arrival_driver="nope").json()["detail"] == "driver_not_found"


def test_request_a_trip_cancel_it_and_keep_it_private(client):
    client.cookies.clear()
    assert request(client).json()["detail"] == "sign_in"
    account(client, "patient@example.com", role="guest")
    assert request(client, phone="call me").json()["detail"] == "bad_phone"
    response = request(client)
    assert response.status_code == 201
    trip = response.json()
    assert trip["reference"].startswith("MED-") and trip["status"] == "requested"
    assert trip["total"] == trip["package"]["cost"]["total"] and trip["package"]["airport"] == "damascus"
    assert trip["package"]["stay_name"]["en"] and trip["package"]["selected"]["stay_id"]
    assert request(client).json()["reference"] == trip["reference"]  # sent twice: one request
    assert len(client.get("/api/medical/trips").json()) == 1
    account(client, "other@example.com", role="guest")
    assert client.get("/api/medical/trips").json() == []
    assert client.post(f"/api/medical/trips/{trip['reference']}/cancel").json()["detail"] == "request_not_found"
    assert client.post("/api/medical/trips/MED-NOPE/cancel").json()["detail"] == "request_not_found"
    sign_in(client, "patient@example.com")
    assert client.post(f"/api/medical/trips/{trip['reference']}/cancel").json()["status"] == "cancelled"
    assert client.post(f"/api/medical/trips/{trip['reference']}/cancel").json()["detail"] == "not_pending"


def test_admin_confirms_and_manages_clinics(client):
    account(client, "patient@example.com", role="guest")
    reference = request(client).json()["reference"]
    assert client.get("/api/admin/medical/trips").status_code == 403
    admin(client)
    row = client.get("/api/admin/medical/trips").json()[0]
    assert row["guest_email"] == "patient@example.com" and row["guest_name"] == "patient"
    url = f"/api/admin/medical/trips/{reference}"
    assert client.post(url, json={"status": "confirmed"}).json()["status"] == "confirmed"
    assert client.post(url, json={"status": "declined"}).json()["detail"] == "not_pending"

    body = {"name": {"en": "New clinic"}, "city": "homs",
            "procedures": [{"key": "lasik", "price": 500, "nights": 3, "visit_days": [1, 2]}]}
    added = client.post("/api/admin/medical/clinics", json=body)
    assert added.status_code == 201
    clinic_id = added.json()["id"]
    assert clinic_id in [c["id"] for c in client.get("/api/medical/clinics").json()]
    hidden = client.put(f"/api/admin/medical/clinics/{clinic_id}", json={**body, "status": "hidden"})
    assert hidden.json()["status"] == "hidden"
    assert clinic_id not in [c["id"] for c in client.get("/api/medical/clinics").json()]
    assert clinic_id in [c["id"] for c in client.get("/api/admin/medical/clinics").json()]
    wrong = {**body, "procedures": [{"key": "lasik", "price": 500, "nights": 3, "visit_days": [3]}]}
    assert client.post("/api/admin/medical/clinics", json=wrong).status_code == 422
    assert client.put("/api/admin/medical/clinics/nope", json=body).json()["detail"] == "clinic_not_found"


def test_medical_trips_leave_with_the_account(client):
    account(client, "patient@example.com", role="guest")
    request(client)
    export = client.get("/api/account/export").json()
    assert export["medical_trips"][0]["procedure"] == "dental_implants"
    refused = client.request("DELETE", "/api/account", json={"password": "long enough"})
    assert refused.json()["detail"] == "open_bookings"  # a requested trip is still open
    client.post(f"/api/medical/trips/{export['medical_trips'][0]['reference']}/cancel")
    assert client.request("DELETE", "/api/account", json={"password": "long enough"}).status_code == 200
    from app.db import SessionLocal
    from app.features.medical_trips import MedicalTrip

    with SessionLocal() as db:
        assert db.query(MedicalTrip).count() == 0


def _set(reference, **values):
    from app.db import SessionLocal
    from app.features.medical_trips import MedicalTrip

    with SessionLocal() as db:
        row = db.get(MedicalTrip, reference)
        for key, value in values.items():
            setattr(row, key, value)
        db.commit()


def test_a_late_answer_does_not_overwrite_a_cancel(client, monkeypatch):
    from app.features import medical_trips

    account(client, "patient@example.com", role="guest")
    reference = request(client).json()["reference"]
    real = medical_trips._find

    def stale(db, ref):
        trip = real(db, ref)  # read as "requested" ...
        _set(ref, status="cancelled")  # ... and cancelled by the other side just after
        return trip

    admin(client)
    monkeypatch.setattr(medical_trips, "_find", stale)
    assert client.post(f"/api/admin/medical/trips/{reference}", json={"status": "confirmed"}).json()["detail"] == "not_pending"
    assert client.get("/api/admin/medical/trips").json()[0]["status"] == "cancelled"


def test_identical_requests_at_once_make_one_trip(client, monkeypatch):
    import time
    from concurrent.futures import ThreadPoolExecutor

    from app.features import medical_trips

    account(client, "patient@example.com", role="guest")
    body = {"clinic_id": clinic(client)["id"], "procedure": "dental_implants", "start": soon(), "guests": 2,
            "airport": "damascus", "phone": PHONE}
    monkeypatch.setattr(medical_trips.secrets, "token_hex", lambda n, make=medical_trips.secrets.token_hex: (time.sleep(0.2), make(n))[1])
    with ThreadPoolExecutor(6) as pool:
        answers = list(pool.map(lambda _: client.post("/api/medical/trips", json=body), range(6)))
    assert {a.status_code for a in answers} == {201}
    assert len({a.json()["reference"] for a in answers}) == 1
    assert len(client.get("/api/medical/trips").json()) == 1


def test_old_or_hidden_trips_cannot_be_confirmed_or_cancelled_late(client):
    account(client, "patient@example.com", role="guest")
    reference = request(client).json()["reference"]
    _set(reference, start_date=syria_today() - timedelta(days=1))
    assert client.post(f"/api/medical/trips/{reference}/cancel").json()["detail"] == "too_late"
    admin(client)
    url = f"/api/admin/medical/trips/{reference}"
    assert client.post(url, json={"status": "confirmed"}).json()["detail"] == "past_date"
    _set(reference, start_date=syria_today() + timedelta(days=5))
    hidden = clinic(client)
    body = {k: hidden[k] for k in ("name", "city", "area", "about", "procedures")}
    client.put(f"/api/admin/medical/clinics/{hidden['id']}", json={**body, "status": "hidden"})
    assert client.post(url, json={"status": "confirmed"}).json()["detail"] == "clinic_not_found"
    assert client.post(url, json={"status": "declined"}).json()["status"] == "declined"


def test_more_than_thirty_people_is_refused(client):
    assert plan(client, guests=45).json()["detail"] == "too_many_guests"
    assert plan(client, guests=0).json()["detail"] == "invalid"


def test_the_whole_trip_is_within_the_booking_horizon(client):
    assert plan(client, start=soon(730)).json()["detail"] == "too_far_ahead"


def test_a_saved_trip_keeps_its_city(client):
    account(client, "patient@example.com", role="guest")
    saved = request(client).json()
    admin(client)
    moved = clinic(client)
    body = {"name": {"en": "Moved"}, "city": "homs", "procedures": moved["procedures"]}
    assert client.put(f"/api/admin/medical/clinics/{moved['id']}", json=body).status_code == 200
    now = client.get("/api/admin/medical/trips").json()[0]
    assert (now["city"], now["clinic_name"]) == ("damascus", saved["clinic_name"])


def test_stays_that_cannot_be_booked_are_left_out(client):
    from app.db import SessionLocal
    from app.features.calendar import BlockedDate
    from app.models import BookingRecord, Place

    place = plan(client).json()["stays"][0]["id"]
    start = date.fromisoformat(soon())

    def offered():
        return place in [s["id"] for s in plan(client).json()["stays"]]

    with SessionLocal() as db:
        block = BlockedDate(place_id=place, day=start)
        db.add(block)
        db.commit()
        assert not offered()
        db.delete(block)
        booking = BookingRecord(reference="DEMO-TAKEN", place_id=place, check_in=start, check_out=start + timedelta(days=2),
                                guests=1, pay_method="card", transaction_number="", total=1, pay_now=0.1, status="accepted")
        db.add(booking)
        db.commit()
        assert not offered()
        db.delete(booking)
        db.get(Place, place).min_nights = 30
        db.commit()
        assert not offered()
        db.get(Place, place).min_nights = 1
        db.commit()
        assert offered()


def test_the_plan_is_rate_limited(client):
    chosen = clinic(client)["id"]
    from app import ratelimit

    for _ in range(600):
        ratelimit.allow("medical_plan:ip", "testclient", 600)
    assert plan(client, clinic_id=chosen).status_code == 429


def test_only_five_requests_may_wait_and_the_phone_may_be_written_differently(client):
    account(client, "patient@example.com", role="guest")
    first = request(client).json()["reference"]
    assert request(client, phone="+963 944-123-456").json()["reference"] == first
    for n in range(1, 5):
        assert request(client, start=soon(20 + n)).status_code == 201
    assert request(client, start=soon(40)).json()["detail"] == "too_many_requests"
    assert request(client).json()["reference"] == first  # a resend still works
    client.post(f"/api/medical/trips/{first}/cancel")
    assert request(client, start=soon(40)).status_code == 201


def test_waiting_requests_come_first_for_the_admin(client):
    account(client, "patient@example.com", role="guest")
    older = request(client).json()["reference"]
    newer = request(client, start=soon(25)).json()["reference"]
    client.post(f"/api/medical/trips/{newer}/cancel")
    admin(client)
    assert [t["reference"] for t in client.get("/api/admin/medical/trips").json()] == [older, newer]


def test_a_request_finishing_after_the_account_is_deleted_saves_nothing(client, monkeypatch):
    from app.db import SessionLocal
    from app.features import medical_trips
    from app.models import User

    account(client, "patient@example.com", role="guest")
    chosen = clinic(client)["id"]
    real = medical_trips.plan

    def slow(db, *args, **kwargs):
        result = real(db, *args, **kwargs)
        with SessionLocal() as other:  # the account is deleted while the trip is being priced
            other.query(User).filter(User.email == "patient@example.com").one().email = "deleted-1@deleted.invalid"
            other.commit()
        return result

    monkeypatch.setattr(medical_trips, "plan", slow)
    assert request(client, clinic_id=chosen).status_code == 401
    with SessionLocal() as db:
        assert db.query(medical_trips.MedicalTrip).count() == 0
