from tests.helpers import account, admin, book, live_place, sign_in, wallet_book


def test_admin_pages_are_for_admins_only(client):
    paths = ["/api/admin/overview", "/api/admin/places", "/api/admin/bookings", "/api/admin/reports"]
    for path in paths:
        assert client.get(path).status_code == 401
    account(client, "host@example.com")
    for path in paths:
        response = client.get(path)
        assert (response.status_code, response.json()["detail"]) == (403, "admins_only")
    assert client.post("/api/admin/places/courtyard-house/suspend").status_code == 403
    assert client.put("/api/admin/settings/rate", json={"rate": 15000}).status_code == 403
    admin(client)
    for path in paths:
        assert client.get(path).status_code == 200


def test_overview_counts(client):
    account(client, "host@example.com")
    place_id = live_place(client)
    account(client, "guest@example.com", role="guest")
    wallet_book(client, place_id)
    book(client, place_id, start_in_days=30)
    admin(client)
    body = client.get("/api/admin/overview").json()
    assert body["users"] == {"host": 1, "guest": 1, "admin": 1}
    assert body["places"] == {"live": 9}
    assert body["bookings"] == {"pending": 2}
    assert body["payments_to_check"] == 1
    assert body["open_reports"] == 0


def test_listing_search(client):
    admin(client)
    found = client.get("/api/admin/places", params={"q": "chalet"}).json()
    assert sorted(p["id"] for p in found) == ["mountain-chalet", "valley-chalet"]
    assert [p["id"] for p in client.get("/api/admin/places", params={"q": "شاليه الوادي"}).json()] == ["valley-chalet"]
    assert len(client.get("/api/admin/places").json()) == 8


def test_suspend_hides_and_blocks_booking(client):
    account(client, "host@example.com")
    place_id = live_place(client)
    account(client, "guest@example.com", role="guest")
    pending = book(client, place_id).json()["reference"]

    admin(client)
    assert client.post(f"/api/admin/places/{place_id}/suspend").json()["status"] == "suspended"
    client.cookies.clear()
    assert place_id not in [p["id"] for p in client.get("/api/places").json()]
    assert place_id not in [p["id"] for p in client.get("/api/search", params={"q": "farm hama"}).json()["places"]]
    assert client.get(f"/api/places/{place_id}").status_code == 404
    sign_in(client, "guest@example.com")
    assert book(client, place_id, start_in_days=30).status_code == 404

    sign_in(client, "host@example.com")
    [mine] = client.get("/api/host/places").json()
    assert mine["status"] == "suspended"
    response = client.post(f"/api/host/places/{place_id}/publish")
    assert (response.status_code, response.json()["detail"]) == (403, "suspended")
    response = client.post(f"/api/host/requests/{pending}/accept")
    assert (response.status_code, response.json()["detail"]) == (409, "place_suspended")

    sign_in(client, "admin@example.com")
    assert client.post(f"/api/admin/places/{place_id}/restore").json()["status"] == "live"
    assert client.get(f"/api/places/{place_id}").status_code == 200
    assert client.post("/api/admin/places/nowhere/suspend").status_code == 404


def test_bookings_list_and_filters(client):
    account(client, "host@example.com")
    place_id = live_place(client)
    account(client, "guest@example.com", role="guest")
    wallet_ref = wallet_book(client, place_id, number="777").json()["reference"]
    card_ref = book(client, place_id, start_in_days=30).json()["reference"]

    admin(client)
    every = client.get("/api/admin/bookings").json()
    assert {b["reference"] for b in every} == {wallet_ref, card_ref}
    [wallet] = client.get("/api/admin/bookings", params={"pay_method": "wallet"}).json()
    assert (wallet["reference"], wallet["transaction_number"], wallet["payment_status"]) == (wallet_ref, "777", "unpaid")
    assert wallet["guest_email"] == "guest@example.com"
    [card] = client.get("/api/admin/bookings", params={"payment": "card"}).json()
    assert card["reference"] == card_ref
    assert client.get("/api/admin/bookings", params={"status": "accepted"}).json() == []
    assert len(client.get("/api/admin/bookings", params={"q": card_ref}).json()) == 1


def test_overview_counts_the_id_checks_waiting_for_an_admin(client):
    """An applicant once waited two days because nothing on the overview showed that a check was waiting."""
    from datetime import datetime, timezone

    from app.db import SessionLocal
    from app.features.verification import Verification
    from app.models import User
    from tests.helpers import account, admin

    account(client, "waiting@example.com")  # a host with a tick already: turn it into a check that waits
    with SessionLocal() as db:
        user = db.query(User).filter(User.email == "waiting@example.com").one()
        row = db.get(Verification, user.id)
        row.status, row.sent_at, row.verified_at = "waiting", datetime.now(timezone.utc), None
        db.commit()
    admin(client)
    assert client.get("/api/admin/overview").json()["verifications_waiting"] == 1
