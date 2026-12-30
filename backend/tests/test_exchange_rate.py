import pytest

from app.db import get_db
from app.features.exchange_rate import Setting, new_pounds
from app.main import app
from tests.helpers import account, admin


def test_rate_is_public_and_set_by_admins(client):
    assert client.get("/api/settings/rate").json() == {"rate": None}
    account(client, "guest@example.com", role="guest")
    assert client.put("/api/admin/settings/rate", json={"rate": 150}).status_code == 403

    admin(client)
    assert client.put("/api/admin/settings/rate", json={"rate": 150}).json() == {"rate": 150}
    assert client.put("/api/admin/settings/rate", json={"rate": 145.5}).json() == {"rate": 145.5}
    assert client.put("/api/admin/settings/rate", json={"rate": -1}).status_code == 422
    client.cookies.clear()
    assert client.get("/api/settings/rate").json() == {"rate": 145.5}

    admin(client, "admin2@example.com")
    assert client.put("/api/admin/settings/rate", json={"rate": None}).json() == {"rate": None}
    assert client.get("/api/settings/rate").json() == {"rate": None}


def test_rates_for_several_currencies(client):

    assert client.get("/api/settings/rates").json() == {"syp": None, "eur": None, "try": None, "aed": None, "sar": None}
    account(client, "guest@example.com", role="guest")
    assert client.put("/api/admin/settings/rates/eur", json={"rate": 0.92}).status_code == 403
    admin(client)
    assert client.put("/api/admin/settings/rates/eur", json={"rate": 0.92}).json()["eur"] == 0.92
    client.put("/api/admin/settings/rates/try", json={"rate": 34.5})
    assert client.put("/api/admin/settings/rates/xyz", json={"rate": 1}).status_code == 422
    assert client.put("/api/admin/settings/rates/eur", json={"rate": -1}).status_code == 422
    # The pound set the old way shows here too, and the other way round.
    client.put("/api/admin/settings/rate", json={"rate": 150})
    rates = client.get("/api/settings/rates").json()
    assert (rates["syp"], rates["eur"], rates["try"], rates["aed"]) == (150, 0.92, 34.5, None)
    client.put("/api/admin/settings/rates/syp", json={"rate": 145})
    assert client.get("/api/settings/rate").json()["rate"] == 145
    assert client.put("/api/admin/settings/rates/eur", json={"rate": None}).json()["eur"] is None


def test_old_pounds_are_converted_to_new_ones():
    assert new_pounds(14800) == 148
    assert new_pounds(14850) == 148.5
    assert new_pounds(1000) == 10  # the line itself counts as old
    assert new_pounds(999.5) == 999.5
    assert new_pounds(148) == 148
    assert new_pounds(new_pounds(14800)) == 148  # converting again changes nothing


def stored(value=None):
    """The raw syp setting in the database; writes it first when a value is given (as an older install did)."""
    session = app.dependency_overrides.get(get_db, get_db)()
    db = next(session)
    try:
        if value is not None:
            db.merge(Setting(key="usd_syp", value=value))
            db.commit()
        setting = db.get(Setting, "usd_syp")
        return setting.value if setting else None
    finally:
        session.close()


def test_a_stored_old_pound_rate_is_shown_in_new_pounds_and_left_as_it_is(client):
    stored("14800.0")
    for _ in range(2):
        assert client.get("/api/settings/rate").json() == {"rate": 148}
        assert client.get("/api/settings/rates").json()["syp"] == 148
    assert stored() == "14800.0"


def test_a_stored_number_that_makes_no_sense_counts_as_no_rate(client):
    stored("150000")
    assert client.get("/api/settings/rate").json() == {"rate": None}
    assert client.get("/api/settings/rates").json()["syp"] is None


@pytest.mark.parametrize("url", ["/api/admin/settings/rate", "/api/admin/settings/rates/syp"])
def test_an_admin_entry_in_old_pounds_is_saved_in_new_pounds(client, url):
    admin(client)
    assert client.put(url, json={"rate": 14800}).status_code == 200
    assert stored() == "148.0"
    assert client.get("/api/settings/rate").json() == {"rate": 148}
    # saving what the form now shows does not divide it again
    client.put(url, json={"rate": 148})
    assert stored() == "148.0"
    # too big even as old pounds: refused, so a saved rate is always under 1000
    refused = client.put(url, json={"rate": 100000})
    assert (refused.status_code, refused.json()["detail"]) == (422, "rate_too_big")
    assert stored() == "148.0"


def test_other_currencies_are_not_converted(client):
    admin(client)
    assert client.put("/api/admin/settings/rates/try", json={"rate": 1500}).json()["try"] == 1500


def test_the_admin_form_can_ask_what_a_number_will_be_saved_as(client):
    url = "/api/admin/settings/rates/syp/preview"
    account(client, "guest@example.com", role="guest")
    assert client.get(url, params={"rate": 14800}).status_code == 403
    admin(client)
    assert client.get(url, params={"rate": 14800}).json() == {"rate": 148}
    assert client.get(url, params={"rate": 148.5}).json() == {"rate": 148.5}
    assert client.get(url, params={"rate": 0}).status_code == 422
    assert client.get(url, params={"rate": 100000}).status_code == 422
    assert stored() is None  # asking saves nothing
