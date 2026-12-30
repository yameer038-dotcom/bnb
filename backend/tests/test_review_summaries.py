"""What guests say (rules, optional AI wording) and the admin's flags on suspicious reviews."""

from datetime import datetime, timedelta, timezone

import pytest

from app.db import SessionLocal
from app.features import review_summaries as rs
from app.features.reviews import Review
from app.models import User
from tests.helpers import account, admin, live_place, sign_in

CLEAN, DIRTY = ("cleanliness", "praise"), ("cleanliness", "complaint")


@pytest.mark.parametrize("text", [
    "The house was not clean.", "It wasn't clean at all.", "Never clean.", "The room was dirty.", "Cleanliness was bad.",
    "البيت مو نظيف", "الغرفة مش نضيفة أبداً", "ما كان نظيف", "المكان وسخ", "النظافة سيئة",
    "La maison n'était pas propre.", "Pas très propre.", "C'était sale.",
    "Die Wohnung war nicht sauber.", "Kein sauberes Bad.", "Alles war schmutzig.",
])
def test_not_clean_is_a_complaint_in_every_language(text):
    found = rs.mentions(text, 5)  # five stars must not turn it into praise
    assert DIRTY in found and CLEAN not in found


@pytest.mark.parametrize("text", [
    "Very clean house.", "Not dirty at all.", "البيت كتير نظيف", "نضيف ومرتب", "La maison était très propre.", "Die Wohnung war sehr sauber.",
])
def test_clean_is_praise(text):
    found = rs.mentions(text, 3)
    assert CLEAN in found and DIRTY not in found


@pytest.mark.parametrize("text,expected", [
    ("There was no water.", ("water", "complaint")),
    ("No problem with the water.", ("water", "praise")),
    ("ما في كهربا", ("electricity", "complaint")),
    ("المي كانت مقطوعة", ("water", "complaint")),
    ("الإنترنت ما كان شغال", ("internet", "complaint")),
    ("ما أحلى المنظر", ("view", "praise")),
    ("Pas d'eau chaude.", ("water", "complaint")),
    ("Das WLAN funktionierte nicht.", ("internet", "complaint")),
    ("Es gab keinen Strom.", ("electricity", "complaint")),
    ("No noise at night.", ("quiet", "praise")),
    ("It was very noisy.", ("quiet", "complaint")),
    ("Not as described.", ("accuracy", "complaint")),
    ("متل الصور تماماً", ("accuracy", "praise")),
])
def test_topics(text, expected):
    topic, polarity = expected
    found = rs.mentions(text, 4 if polarity == "complaint" else 3)
    assert expected in found
    assert (topic, "praise" if polarity == "complaint" else "complaint") not in found


@pytest.mark.parametrize("text", [
    "There was no water and the pool was great.", "The pool was great and there was no water.",
    "المسبح حلو وما في مي", "La piscine était super et pas d'eau.", "Der Pool war toll und es gab kein Wasser.",
])
def test_praise_nearby_does_not_hide_a_missing_thing(text):
    assert {("water", "complaint"), ("pool", "praise")} <= rs.mentions(text, 4)


def test_negation_stops_at_and_and_but():
    assert rs.mentions("مو وسخ أبداً", 3) == {CLEAN}
    assert rs.mentions("Not clean but quiet.", 3) == {DIRTY, ("quiet", "praise")}
    assert ("quiet", "praise") in rs.mentions("مو نظيف وهادي", 3)
    assert ("quiet", "praise") in rs.mentions("Not only quiet but spotless.", 3)


def test_bare_mention_follows_the_stars():
    assert ("pool", "praise") in rs.mentions("We used the pool.", 5)
    assert ("pool", "complaint") in rs.mentions("We used the pool.", 1)
    assert rs.mentions("We used the pool.", 3) == set()
    assert rs.mentions("Hello there, we came on Tuesday.", 5) == set()


def test_summary_counts_repeats_once_per_review():
    reviews = [("Clean, clean, very clean.", 5), ("Very clean.", 5), ("Dirty.", 2), ("Not clean.", 2), ("Great host.", 5)]
    praise, complaints = rs.summarize(reviews)
    assert praise == [("cleanliness", 2)]  # one mention of the host is not "repeated"
    assert complaints == [("cleanliness", 2)]


# The API

def add_reviews(place_id, texts, email="guest@example.com", when=None, prefix="R"):
    """Reviews straight into the database (test_reviews.py checks the real way)."""
    with SessionLocal() as db:
        guest = db.query(User).filter(User.email == email).one()
        for i, (text, stars) in enumerate(texts):
            db.add(Review(booking_reference=f"{prefix}-{place_id}-{i}", place_id=place_id, guest_id=guest.id, stars=stars, text=text,
                          created_at=when or datetime.now(timezone.utc) - timedelta(days=30 * (i + 1))))
        db.commit()


FIVE = [("Very clean and quiet.", 5), ("Clean house, but there was no water.", 3), ("البيت نظيف بس ما في مي", 3),
        ("Sehr sauber und ruhig.", 5), ("Terrible.", 1)]


def setup(client):
    account(client, "host@example.com")
    place_id = live_place(client)
    account(client, "guest@example.com", role="guest")
    client.cookies.clear()
    return place_id


def test_summary_needs_five_reviews(client):
    place_id = setup(client)
    add_reviews(place_id, FIVE[:4])
    body = client.get(f"/api/places/{place_id}/review-summary").json()
    assert body == {"based_on": 4, "enough": False, "low_ratings": 0, "praise": [], "complaints": []}


def test_summary(client):
    place_id = setup(client)
    add_reviews(place_id, FIVE)
    body = client.get(f"/api/places/{place_id}/review-summary?lang=ar").json()
    assert (body["based_on"], body["enough"], body["low_ratings"]) == (5, True, 1)
    assert body["praise"] == [{"topic": "cleanliness", "count": 4, "text": None}, {"topic": "quiet", "count": 2, "text": None}]
    assert body["complaints"] == [{"topic": "water", "count": 2, "text": None}]
    assert client.get("/api/places/nope/review-summary").status_code == 404


def test_ai_is_off_by_default(client, monkeypatch):
    place_id = setup(client)
    add_reviews(place_id, FIVE)
    monkeypatch.setattr(rs, "ask_json", lambda *a, **k: pytest.fail("the AI was called"))
    monkeypatch.setattr(rs, "has_credentials", lambda: True)
    monkeypatch.delenv("AI_REVIEWS", raising=False)
    assert client.get(f"/api/places/{place_id}/review-summary").status_code == 200


def test_ai_words_only_what_the_rules_found_and_is_cached(client, monkeypatch):
    place_id = setup(client)
    add_reviews(place_id, FIVE)
    calls = []

    def fake(system, text, schema, **kwargs):
        calls.append(text)
        return {"items": [
            {"id": "praise:cleanliness", "text": "Spotlessly clean"},
            {"id": "praise:quiet", "text": "Quiet, with a great pool"},  # a topic nobody found
            {"id": "complaint:water", "text": "Water was great"},  # turns a complaint into praise
            {"id": "praise:pool", "text": "Lovely pool"},
        ]}

    rs._cache.clear()
    monkeypatch.setenv("AI_REVIEWS", "1")
    monkeypatch.setattr(rs, "has_credentials", lambda: True)
    monkeypatch.setattr(rs, "ask_json", fake)
    for _ in range(2):
        body = client.get(f"/api/places/{place_id}/review-summary?lang=en").json()
        assert [(i["topic"], i["text"]) for i in body["praise"]] == [("cleanliness", "Spotlessly clean"), ("quiet", None)]
        assert [(i["topic"], i["text"]) for i in body["complaints"]] == [("water", None)]
    assert len(calls) == 1
    assert "Terrible" not in calls[0]  # no review text leaves the server


def test_ai_failure_falls_back_to_the_rules(client, monkeypatch):
    place_id = setup(client)
    add_reviews(place_id, FIVE)

    def broken(*a, **k):
        raise RuntimeError("down")

    rs._cache.clear()
    monkeypatch.setenv("AI_REVIEWS", "1")
    monkeypatch.setattr(rs, "has_credentials", lambda: True)
    monkeypatch.setattr(rs, "ask_json", broken)
    body = client.get(f"/api/places/{place_id}/review-summary").json()
    assert body["complaints"] == [{"topic": "water", "count": 2, "text": None}]


# The admin's flags

def flags(client):
    response = client.get("/api/admin/review-flags")
    assert response.status_code == 200
    return {(f["place_id"], f["text"]): {r["code"] for r in f["reasons"]} for f in response.json()}


def test_only_the_admin_sees_flags(client):
    setup(client)
    assert client.get("/api/admin/review-flags").status_code == 401
    for email in ("guest@example.com", "host@example.com"):
        sign_in(client, email)
        assert client.get("/api/admin/review-flags").status_code == 403


def test_same_text_on_two_listings_and_bursts(client):
    account(client, "host@example.com")
    first, second = live_place(client), live_place(client)
    account(client, "guest@example.com", role="guest")
    copy = "Amazing place, the best stay of my whole life!"
    add_reviews(first, [(copy, 5), ("Great stay!", 5)])
    add_reviews(second, [("amazing place the best stay of my whole life", 5), ("Great stay!", 5)], prefix="S")
    now = datetime.now(timezone.utc)
    add_reviews(first, [(f"Burst review number {i}", 5) for i in range(3)], when=now, prefix="B")
    admin(client)
    found = flags(client)
    assert found[(first, copy)] == {"same_text"}
    assert found[(second, "amazing place the best stay of my whole life")] == {"same_text"}
    assert (first, "Great stay!") not in found  # short common words are not a copy
    assert found[(first, "Burst review number 0")] == {"burst"}
    assert len(found) == 5
    # nothing is removed
    assert len(client.get(f"/api/places/{first}/reviews").json()) == 5


def test_reviewer_linked_to_the_owner(client):
    account(client, "ho.st@gmail.com")
    place_id = live_place(client)
    account(client, "host+fan@gmail.com", role="guest")
    account(client, "friend@example.com", role="guest")
    account(client, "stranger@example.com", role="guest")
    with SessionLocal() as db:
        owner = db.query(User).filter(User.email == "ho.st@gmail.com").one()
        db.query(User).filter(User.email == "friend@example.com").one().phone = owner.phone
        db.commit()
    add_reviews(place_id, [("Alias of the owner", 5)], email="host+fan@gmail.com", prefix="A")
    add_reviews(place_id, [("Same phone as the owner", 5)], email="friend@example.com", prefix="F",
                when=datetime.now(timezone.utc) - timedelta(days=200))
    add_reviews(place_id, [("Nothing to do with the owner", 5)], email="stranger@example.com", prefix="N",
                when=datetime.now(timezone.utc) - timedelta(days=300))
    admin(client)
    response = client.get("/api/admin/review-flags").json()
    assert {f["text"]: [r["detail"] for r in f["reasons"] if r["code"] == "owner_link"] for f in response} == {
        "Alias of the owner": ["email"], "Same phone as the owner": ["phone"]}


def test_hosts_reviewing_each_other(client):
    account(client, "one@example.com")
    first = live_place(client)
    account(client, "two@example.com")
    second = live_place(client)
    add_reviews(first, [("I visited my colleague", 5)], email="two@example.com")
    add_reviews(second, [("And I visited back", 5)], email="one@example.com", prefix="S",
                when=datetime.now(timezone.utc) - timedelta(days=90))
    admin(client)
    assert flags(client) == {(first, "I visited my colleague"): {"owner_link"}, (second, "And I visited back"): {"owner_link"}}
