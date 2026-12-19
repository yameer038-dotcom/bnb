from datetime import timedelta

from app.clock import syria_today
from app.db import SessionLocal
from app.models import BookingRecord
from tests.helpers import account, book, live_place, sign_in

TEXT = "Lovely stay, quiet and clean."


def move_to_past(reference, days_ago=1):
    """Make a booking's check-out lie in the past (or today with days_ago=0)."""
    with SessionLocal() as db:
        booking = db.get(BookingRecord, reference)
        booking.check_out = syria_today() - timedelta(days=days_ago)
        booking.check_in = booking.check_out - timedelta(days=2)
        db.commit()


def stay(client, place_id, email="guest@example.com", start_in_days=7, accept=True, past=True):
    """A booking by this guest, accepted by the host, with check-out in the past."""
    sign_in(client, email)
    reference = book(client, place_id, start_in_days=start_in_days).json()["reference"]
    if accept:
        sign_in(client, "host@example.com")
        assert client.post(f"/api/host/requests/{reference}/accept").status_code == 200
    if past:
        move_to_past(reference)
    sign_in(client, email)
    return reference


def setup(client):
    account(client, "host@example.com")
    place_id = live_place(client)
    account(client, "guest@example.com", role="guest")
    return place_id


def review(client, reference, stars=5, text=TEXT):
    return client.post("/api/reviews", json={"reference": reference, "stars": stars, "text": text})


def test_review_after_checkout_of_accepted_booking(client):
    place_id = setup(client)
    reference = stay(client, place_id)
    assert client.get("/api/reviews/trips").json() == [{"reference": reference, "state": "can"}]
    response = review(client, reference, 4)
    assert response.status_code == 201
    assert (response.json()["stars"], response.json()["text"], response.json()["reply"]) == (4, TEXT, None)
    assert client.get("/api/reviews/trips").json() == [{"reference": reference, "state": "done"}]


def test_review_allowed_on_checkout_day(client):
    place_id = setup(client)
    reference = stay(client, place_id, past=False)
    move_to_past(reference, days_ago=0)
    assert review(client, reference).status_code == 201


def test_not_before_checkout(client):
    place_id = setup(client)
    reference = stay(client, place_id, past=False)
    assert client.get("/api/reviews/trips").json() == []
    response = review(client, reference)
    assert (response.status_code, response.json()["detail"]) == (409, "too_early")


def test_only_accepted_bookings(client):
    place_id = setup(client)
    pending = stay(client, place_id, accept=False)
    response = review(client, pending)
    assert (response.status_code, response.json()["detail"]) == (409, "not_accepted")

    declined = stay(client, place_id, start_in_days=30, accept=False, past=False)
    sign_in(client, "host@example.com")
    client.post(f"/api/host/requests/{declined}/decline")
    move_to_past(declined)
    sign_in(client, "guest@example.com")
    assert review(client, declined).json()["detail"] == "not_accepted"
    assert client.get("/api/reviews/trips").json() == []


def test_only_once(client):
    place_id = setup(client)
    reference = stay(client, place_id)
    assert review(client, reference).status_code == 201
    response = review(client, reference, 1)
    assert (response.status_code, response.json()["detail"]) == (409, "already_reviewed")


def test_only_the_guest_of_the_booking(client):
    place_id = setup(client)
    reference = stay(client, place_id)
    account(client, "other@example.com", role="guest")
    response = review(client, reference)
    assert (response.status_code, response.json()["detail"]) == (403, "not_yours")
    sign_in(client, "host@example.com")
    assert review(client, reference).status_code == 403
    client.cookies.clear()
    assert review(client, reference).status_code == 401
    sign_in(client, "guest@example.com")
    assert review(client, "DEMO-NOPE").status_code == 404


def test_stars_and_text_length(client):
    place_id = setup(client)
    reference = stay(client, place_id)
    for stars in (0, 6, -1):
        assert review(client, reference, stars).json()["detail"] == "bad_stars"
    for text in ("too short", " " * 20, "x" * 1001):
        assert review(client, reference, 5, text).json()["detail"] == "review_length"
    assert review(client, reference, 1, "x" * 1000).status_code == 201


def test_host_replies_once(client):
    place_id = setup(client)
    reference = stay(client, place_id)
    review_id = review(client, reference).json()["id"]

    # The guest and strangers cannot reply.
    assert client.post(f"/api/reviews/{review_id}/reply", json={"text": "me too"}).status_code == 403
    account(client, "other@example.com")
    response = client.post(f"/api/reviews/{review_id}/reply", json={"text": "hi"})
    assert (response.status_code, response.json()["detail"]) == (403, "not_yours")

    sign_in(client, "host@example.com")
    assert client.get(f"/api/places/{place_id}/reviews").json()[0]["can_reply"] is True
    assert client.post(f"/api/reviews/{review_id}/reply", json={"text": "  "}).json()["detail"] == "reply_length"
    assert client.post(f"/api/reviews/{review_id}/reply", json={"text": "x" * 1001}).json()["detail"] == "reply_length"
    response = client.post(f"/api/reviews/{review_id}/reply", json={"text": "Thank you!"})
    assert (response.status_code, response.json()["reply"]) == (200, "Thank you!")
    again = client.post(f"/api/reviews/{review_id}/reply", json={"text": "Again"})
    assert (again.status_code, again.json()["detail"]) == (409, "already_replied")
    assert client.get(f"/api/places/{place_id}/reviews").json()[0]["can_reply"] is False
    assert client.post("/api/reviews/999/reply", json={"text": "x"}).status_code == 404


def test_rating_average_and_reviews_newest_first(client):
    place_id = setup(client)
    place = client.get(f"/api/places/{place_id}").json()
    assert (place["rating"], place["review_count"]) == (None, 0)

    account(client, "second@example.com", role="guest")
    first = stay(client, place_id)
    second = stay(client, place_id, email="second@example.com", start_in_days=20)
    third = stay(client, place_id, start_in_days=40)

    sign_in(client, "guest@example.com")
    review(client, first, 5, "First review text")
    sign_in(client, "second@example.com")
    review(client, second, 4, "Second review text")
    sign_in(client, "guest@example.com")
    review(client, third, 4, "Third review text")

    place = client.get(f"/api/places/{place_id}").json()
    assert (place["rating"], place["review_count"]) == (4.33, 3)
    listed = next(p for p in client.get("/api/places").json() if p["id"] == place_id)
    assert (listed["rating"], listed["review_count"]) == (4.33, 3)

    client.cookies.clear()
    reviews = client.get(f"/api/places/{place_id}/reviews").json()
    assert [r["text"] for r in reviews] == ["Third review text", "Second review text", "First review text"]
    assert [r["guest_name"] for r in reviews] == ["guest", "second", "guest"]
    assert not any(r["can_reply"] for r in reviews)


def test_places_without_reviews(client):
    for place in client.get("/api/places").json():
        assert (place["rating"], place["review_count"]) == (None, 0)
    assert client.get("/api/places/nope/reviews").status_code == 404
