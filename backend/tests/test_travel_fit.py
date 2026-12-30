"""Travel fit for medical trips: a clinic's second visit, a home's lift or ground floor, and the price split per part."""

from sqlalchemy import inspect, text

from app.db import add_missing_columns, engine
from tests.helpers import account, admin, live_place
from tests.test_medical_trips import clinic, plan

PY = "/api/admin/medical/clinics"


def body(**offer):
    return {"name": {"en": "Test clinic"}, "city": "damascus",
            "procedures": [{"key": "dental_implants", "price": 400, "nights": 5, "visit_days": [1], **offer}]}


def test_a_second_visit_is_only_there_when_the_clinic_says_so(client):
    admin(client)
    plain = client.post(PY, json=body()).json()
    assert "second_visit_months" not in plain["procedures"][0]
    said = client.put(f"{PY}/{plain['id']}", json=body(second_visit_months=4)).json()
    assert said["procedures"][0]["second_visit_months"] == 4
    planned = plan(client, clinic_id=plain["id"]).json()
    assert planned["procedure"]["second_visit_months"] == 4
    assert client.put(f"{PY}/{plain['id']}", json=body(second_visit_months=None)).json()["procedures"][0].keys() == {
        "key", "price", "nights", "visit_days"}


def test_a_second_visit_is_a_sensible_number_of_months(client):
    admin(client)
    for wrong in (0, 25, "soon"):
        assert client.post(PY, json=body(second_visit_months=wrong)).status_code == 422


def test_the_price_split_of_every_part_adds_up(client):
    p = plan(client).json()
    splits = p["splits"]
    assert set(splits) == {"clinic", "stay", "arrival", "departure", "shuttle"}
    assert splits["clinic"] == {"pay_now": 0, "pay_later": p["cost"]["treatment"]}
    assert round(sum(s["pay_now"] for s in splits.values()), 2) == p["cost"]["pay_now"]
    assert round(sum(s["pay_later"] for s in splits.values()), 2) == p["cost"]["pay_later"]
    for part in ("stay", "arrival", "departure", "shuttle"):
        assert round(splits[part]["pay_now"] + splits[part]["pay_later"], 2) == p["cost"][part]
    empty = plan(client, stay_id="none").json()
    assert empty["splits"]["stay"] == {"pay_now": 0, "pay_later": 0}


def test_lift_or_ground_floor_is_unknown_until_the_host_says(client):
    account(client, "lift@example.com")
    place = live_place(client)
    url = f"/api/host/places/{place}"
    assert client.get(url).json()["lift_or_ground"] is None
    assert client.patch(url, json={"lift_or_ground": True}).json()["lift_or_ground"] is True
    assert client.patch(url, json={"price": 60}).json()["lift_or_ground"] is True  # an edit of something else keeps it
    assert client.get(f"/api/places/{place}").json()["lift_or_ground"] is True
    assert client.patch(url, json={"lift_or_ground": False}).json()["lift_or_ground"] is False
    assert client.patch(url, json={"lift_or_ground": None}).json()["lift_or_ground"] is None


def test_an_existing_database_gets_the_lift_column(client):
    with engine.begin() as connection:
        connection.execute(text("ALTER TABLE places DROP COLUMN lift_or_ground"))
    add_missing_columns()
    assert "lift_or_ground" in {c["name"] for c in inspect(engine).get_columns("places")}
    assert client.get("/api/places").json()[0]["lift_or_ground"] is None
    assert clinic(client)


def test_a_column_that_is_already_there_is_not_a_crash(client, monkeypatch):
    """Two servers starting at once, or a connection that still sees the old schema."""
    from sqlalchemy.engine.reflection import Inspector

    real = Inspector.get_columns
    monkeypatch.setattr(Inspector, "get_columns", lambda self, name, **kw: [c for c in real(self, name, **kw) if c["name"] != "lift_or_ground"])
    add_missing_columns()

