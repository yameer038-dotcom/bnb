"""The verified tick: the host's 4 steps, the admin's review, removal, expiry and privacy."""

from datetime import datetime, timedelta, timezone

from tests.helpers import account, admin, live_place, sign_in

JPEG = b"\xff\xd8\xff\xe0" + b"0" * 200
PDF = b"%PDF-1.4 sample"


def new_host(client, email="new@example.com"):
    """A host with a verified phone and a draft home, but no tick."""
    account(client, email, verified=False)
    from tests.helpers import verify_phone
    verify_phone(email)
    draft = client.post("/api/host/places", json={"type": "farm", "city": "hama", "price": 40, "name": {"en": "Farm"}}).json()
    return draft["id"]


def do_steps(client, slot_index=0):
    assert client.put("/api/verification/consent").status_code == 200  # agree to the checking first
    for slot in ("id_front", "id_back", "selfie"):
        assert client.put(f"/api/verification/files/{slot}", content=JPEG).status_code == 200
    assert client.put("/api/verification/files/home_proof", content=PDF).status_code == 200
    assert client.put("/api/verification/home-proof-type", json={"home_proof_type": "utility_bill"}).status_code == 200
    slot = client.get("/api/verification/slots").json()[slot_index]
    return client.put("/api/verification/call", json={"at": slot}).json()


def test_a_home_goes_live_only_once_its_host_is_verified(client):
    place_id = new_host(client)
    assert client.get("/api/verification").json()["status"] == "not_started"
    response = client.post(f"/api/host/places/{place_id}/publish")
    assert (response.status_code, response.json()["detail"]) == (400, "not_verified")


def test_four_steps_then_send(client):
    new_host(client)
    first = client.get("/api/verification").json()
    assert first["steps"] == {"phone": True, "id": False, "proof": False, "call": False} and first["done"] == 1
    assert client.post("/api/verification/send").json()["detail"] == "steps_missing"
    out = do_steps(client)
    assert out["done"] == 4 and out["call_needed"]
    assert client.post("/api/verification/send").json()["status"] == "waiting"
    assert client.put("/api/verification/files/selfie", content=JPEG).json()["detail"] == "already_sent"


def test_only_pictures_and_pdfs_are_taken(client):
    new_host(client)
    assert client.put("/api/verification/consent").status_code == 200
    assert client.put("/api/verification/files/id_front", content=b"<script>").status_code == 415
    assert client.put("/api/verification/files/passport_of_someone", content=JPEG).status_code == 404


def test_the_admin_approves_and_the_home_can_go_live(client):
    place_id = new_host(client)
    do_steps(client)
    client.post("/api/verification/send")
    me = client.get("/api/auth/me").json()["id"]
    admin(client)
    [item] = client.get("/api/admin/verifications").json()
    assert item["user_id"] == me and item["offers"] == ["home"]
    detail = client.get(f"/api/admin/verifications/{me}").json()
    assert set(detail["files"]) == {"id_front", "id_back", "selfie", "home_proof"}
    assert client.get(detail["files"]["selfie"]).status_code == 200
    incomplete = client.post(f"/api/admin/verifications/{me}/decide", json={"action": "approve", "checked": ["name_matches"]})
    assert incomplete.json()["detail"] == "checklist_incomplete"
    checks = ["name_matches", "face_matches", "proof_matches", "call_done"]
    assert client.post(f"/api/admin/verifications/{me}/decide", json={"action": "approve", "checked": checks}).json()["status"] == "verified"
    sign_in(client, "new@example.com")
    assert client.post(f"/api/host/places/{place_id}/publish").json()["status"] == "live"
    place = client.get(f"/api/places/{place_id}").json()
    assert place["host_tick"]["checks"] == ["id", "home_call", "whatsapp"] and place["host_first_name"] == "new"


def test_a_fix_or_rejection_needs_a_reason(client):
    new_host(client)
    do_steps(client)
    client.post("/api/verification/send")
    me = client.get("/api/auth/me").json()["id"]
    admin(client)
    assert client.post(f"/api/admin/verifications/{me}/decide", json={"action": "fix"}).json()["detail"] == "reason_needed"
    assert client.post(f"/api/admin/verifications/{me}/decide", json={"action": "fix", "reason": "The bill is cut off"}).json()["status"] == "needs_fix"
    sign_in(client, "new@example.com")
    mine = client.get("/api/verification").json()
    assert (mine["status"], mine["reason"]) == ("needs_fix", "The bill is cut off")
    assert client.put("/api/verification/files/home_proof", content=PDF).status_code == 200  # can fix and send again
    assert client.post("/api/verification/send").json()["status"] == "waiting"


def test_photos_are_for_admins_only(client):
    new_host(client)
    do_steps(client)
    me = client.get("/api/auth/me").json()["id"]
    assert client.get(f"/api/admin/verifications/{me}/files/selfie").status_code == 403
    account(client, "nosy@example.com", role="guest")
    assert client.get(f"/api/admin/verifications/{me}").status_code == 403


def test_removing_a_tick_takes_listings_offline_and_lists_the_guests(client):
    from tests.helpers import book

    account(client, "host@example.com")
    place_id = live_place(client)
    me = client.get("/api/auth/me").json()["id"]
    account(client, "guest@example.com", role="guest")
    book(client, place_id)
    admin(client)
    assert client.post(f"/api/admin/verifications/{me}/remove", json={"reason": "x"}).status_code == 422
    out = client.post(f"/api/admin/verifications/{me}/remove", json={"reason": "Photos are not of this home"}).json()
    assert out["offline"] == [place_id] and out["guests"][0]["name"] == "guest"
    assert client.get(f"/api/places/{place_id}").status_code == 404
    sign_in(client, "host@example.com")
    mine = client.get("/api/verification").json()
    assert (mine["status"], mine["reason"]) == ("removed", "Photos are not of this home")


def test_a_tick_lasts_a_year_and_a_new_phone_is_checked_again(client):
    from app.db import SessionLocal
    from app.features.verification import Verification

    account(client, "host@example.com")
    me = client.get("/api/auth/me").json()["id"]
    assert client.get("/api/verification").json()["status"] == "verified"
    with SessionLocal() as db:
        db.get(Verification, me).verified_at = datetime.now(timezone.utc) - timedelta(days=366)
        db.commit()
    assert client.get("/api/verification").json()["reason"] == "expired"
    with SessionLocal() as db:
        db.get(Verification, me).verified_at = datetime.now(timezone.utc)
        db.commit()
    client.put("/api/account/phone", json={"phone": "+963 944 123 456"})
    mine = client.get("/api/verification").json()
    assert (mine["status"], mine["reason"]) == ("needs_fix", "phone_changed")


def test_photos_are_deleted_30_days_after_the_decision(client):
    from app.db import SessionLocal
    from app.features.verification import Verification, private_dir, purge_old_photos

    new_host(client)
    do_steps(client)
    me = client.get("/api/auth/me").json()["id"]
    with SessionLocal() as db:
        row = db.get(Verification, me)
        names = list(row.files.values())
        row.status, row.decided_at = "verified", datetime.now(timezone.utc) - timedelta(days=31)
        row.files_at = datetime.now(timezone.utc) - timedelta(days=31)  # uploaded then too (BE4-09: the newer of the two counts)
        row.checked = ["name_matches"]
        db.commit()
        purge_old_photos(db)
        assert db.get(Verification, me).files == {} and db.get(Verification, me).checked == ["name_matches"]
    assert not any((private_dir() / n).exists() for n in names)


def test_drivers_need_the_tick_but_event_organizers_dont(client):
    new_host(client, "both@example.com")
    driver = client.post("/api/provider/transport", json={"vehicle": "sedan", "make_model": "Kia Rio", "seats": 4, "city": "damascus",
                                                        "airport_prices": {"damascus": 20}}).json()
    assert client.post(f"/api/provider/transport/{driver['id']}/publish").json()["detail"] == "not_verified"
    event = client.post("/api/provider/events", json={"category": "music", "weekdays": [4], "tickets": {"standard": 5},
                                                      "capacity": 10, "city": "damascus"}).json()
    assert client.post(f"/api/provider/events/{event['id']}/publish").json()["status"] == "live"
    assert client.get("/api/verification").json()["offers"] == ["home", "driver"]


def test_the_support_number_is_one_setting_and_hidden_until_set(client, monkeypatch):
    monkeypatch.delenv("SUPPORT_WHATSAPP", raising=False)
    assert client.get("/api/settings/support").json() == {"whatsapp": None}
    monkeypatch.setenv("SUPPORT_WHATSAPP", "0944 123 456")
    assert client.get("/api/settings/support").json() == {"whatsapp": "963944123456"}


def test_house_rules_are_set_by_the_host_with_defaults(client):
    account(client, "host@example.com")
    place_id = live_place(client)
    place = client.get(f"/api/places/{place_id}").json()
    assert (place["cancel_rule"], place["check_in_time"], place["check_out_time"]) == ("moderate", "14:00", "12:00")
    body = {"cancel_rule": "firm", "check_in_time": "15:00", "smoking": False, "quiet_hours": "23:00-08:00", "house_rules": {"en": "Shoes off inside"}}
    assert client.patch(f"/api/host/places/{place_id}", json=body).status_code == 200
    place = client.get(f"/api/places/{place_id}").json()
    assert (place["cancel_rule"], place["check_in_time"], place["quiet_hours"]) == ("firm", "15:00", "23:00-08:00")
    assert client.patch(f"/api/host/places/{place_id}", json={"cancel_rule": "never"}).status_code == 422
    assert client.patch(f"/api/host/places/{place_id}", json={"quiet_hours": "late"}).status_code == 422


def test_a_host_whose_tick_was_removed_can_apply_again(client):  # TRUST-02
    place_id = new_host(client)
    do_steps(client)
    client.post("/api/verification/send")
    me = client.get("/api/auth/me").json()["id"]
    admin(client)
    checks = ["name_matches", "face_matches", "proof_matches", "call_done"]
    client.post(f"/api/admin/verifications/{me}/decide", json={"action": "approve", "checked": checks})
    sign_in(client, "new@example.com")
    assert client.post(f"/api/host/places/{place_id}/publish").json()["status"] == "live"
    sign_in(client, "admin@example.com")
    client.post(f"/api/admin/verifications/{me}/remove", json={"reason": "Photos are not of this home"})
    assert client.get(f"/api/places/{place_id}").status_code == 404

    sign_in(client, "new@example.com")
    assert client.post("/api/verification/send").json()["detail"] == "removed"  # stuck until an admin allows it
    sign_in(client, "admin@example.com")
    assert [x["user_id"] for x in client.get("/api/admin/verifications?status=removed").json()] == [me]
    assert client.post(f"/api/admin/verifications/{me}/reopen").json()["status"] == "needs_fix"
    assert client.post(f"/api/admin/verifications/{me}/reopen").json()["detail"] == "not_removed"

    sign_in(client, "new@example.com")
    mine = client.get("/api/verification").json()
    assert (mine["status"], mine["reason"]) == ("needs_fix", "reopened")
    assert client.post("/api/verification/send").json()["status"] == "waiting"
    sign_in(client, "admin@example.com")
    assert client.post(f"/api/admin/verifications/{me}/decide", json={"action": "approve", "checked": checks}).json()["status"] == "verified"
    assert client.get(f"/api/places/{place_id}").status_code == 200  # back online
