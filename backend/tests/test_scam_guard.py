"""Scam guard: plain rules that warn under a message, and the admin's queue. Nothing is punished automatically."""

from datetime import datetime, timedelta, timezone

import pytest

from app.scam_rules import reasons
from tests.helpers import account, admin, book, live_place, sign_in

ASKS = [
    # English
    "Please send the deposit by Western Union",
    "Can you pay me with PayPal instead?",
    "Send the money to this number 0933123456",
    "Transfer the deposit to my account and the room is yours",
    "Pay to this number: 0944 000 111",
    "WhatsApp me on +963933123456",
    "Message me on Telegram, it is easier",
    "Let's continue on whatsapp",
    "Do you have WhatsApp?",
    "My IBAN is DE89 3700 0400 4405 3201 3000",
    "DE89370400440532013000",
    "You can pay in USDT",
    "I only take bitcoin",
    "It is cheaper if you pay outside the app",
    "A bank transfer is fine for me",
    "Send it to my Syriatel Cash number",
    "MoneyGram works",
    "pls wats app me",
    "Send 50$ to 0933123456",
    "send me 50 dollars first",
    "Please pay the deposit first by transfer",
    "Pay me directly, not through the app",
    "ادفعلي مباشرة بلا التطبيق",
    "حولي 50 دولار",
    "Payez-moi directement, sans passer par l'application",
    "Bezahlen Sie mir direkt, ohne die App",
    "Send the deposit now, the rest in cash on arrival",
    # Arabic
    "ابعتلي العربون على هالرقم",
    "حوّلي المصاري ويسترن يونيون",
    "راسلني واتساب",
    "حاكيني عالواتس",
    "تواصل معي على التلغرام",
    "ادفع برا التطبيق أرخص إلك",
    "ابعت حوالة على اسمي",
    "بتقدر تدفع بيتكوين",
    "هاد رقم الآيبان تبعي",
    "حول المصاري على رقمي",
    "بعتلي ع الواتساب",
    # French
    "Envoyez l'acompte par Western Union",
    "Écrivez-moi sur WhatsApp",
    "Faites un virement, s'il vous plaît",
    "On peut régler en dehors de l'application",
    "Envoyez l'argent à ce numéro",
    "Contactez-moi par Telegram",
    # German
    "Bitte überweisen Sie die Anzahlung",
    "Schreib mir auf WhatsApp",
    "Zahlen Sie außerhalb der App",
    "Schicken Sie das Geld an diese Nummer",
    "Ich nehme auch Krypto",
    "UEBERWEISUNG geht auch",
]

ORDINARY = [
    "I will pay the rest in cash at the door",
    "Can I pay cash when we arrive?",
    "Is there a deposit for the pool?",
    "I paid the booking fee with ShamCash in the app",
    "We arrive in about two hours, my number is 0933123456",
    "Call me when you are close",
    "Otherwise we will come tomorrow",
    "Does the wifi work well enough for WhatsApp calls?",
    "Is airport transfer possible?",
    "Can you send me the location?",
    "Send me a few more photos of the pool",
    "Is there a bank near the house?",
    "My booking reference is BK23ABCD1234567890",
    "رح ادفع الباقي كاش عالباب",
    "بدفع نقداً وقت الوصول",
    "منوصل بعد حوالي ساعتين",
    "دفعت العربون بالتطبيق عن طريق شام كاش",
    "في مصاري لازم ندفعها زيادة؟",
    "عندي سؤال حول المبلغ",
    "ابعتلي الموقع لو سمحت",
    "Je paierai en espèces à l'arrivée",
    "Faut-il un acompte en plus sur place ?",
    "Y a-t-il un transfert depuis l'aéroport ?",
    "Ich zahle bar an der Tür",
    "Gibt es einen Transfer vom Flughafen?",
    "Das Parken ist außerhalb, direkt neben dem Haus",
    "I will transfer the rest of the amount in cash when we meet",
    "Can you send me the price of the extra payment?",
    "I'll add the children to the booking, is telegram blocked there?",
    "المحلات يلي حولي بتاخد دولار؟",
    "ممكن تبعتلي صور، وقديش الدفعه عند الوصول؟",
    "ابعتلي الموقع، المبلغ الباقي كاش",
    "Est-ce que je dois envoyer mes papiers avant le paiement ?",
    "Schicken Sie mir bitte die Adresse, das Geld zahle ich bar",
    "Wir schicken die Ausweise vor der Zahlung",
    "Is the house easy to find without the website map?",
    "",
]


@pytest.mark.parametrize("text", ASKS)
def test_rules_catch_asking_to_pay_or_leave(text):
    assert reasons(text), text


@pytest.mark.parametrize("text", ORDINARY)
def test_rules_leave_ordinary_messages_alone(text):
    assert reasons(text) == [], text


def test_rules_stay_quick_on_long_hostile_text():
    import time

    start = time.monotonic()
    for piece in ("a", "send ", "DE12 ", "de1234567890", "ابعت ", "pay to "):
        reasons((piece * 2000)[:2000])
    assert time.monotonic() - start < 2


def setup(client):
    account(client, "host@example.com")
    place_id = live_place(client)
    account(client, "guest@example.com", role="guest")
    assert book(client, place_id).status_code == 201
    return place_id, client.post("/api/conversations", json={"place_id": place_id}).json()["id"]


def say(client, conversation_id, text):
    response = client.post(f"/api/conversations/{conversation_id}/messages", json={"text": text})
    assert response.status_code == 201, response.text
    return response.json()


def queue(client):
    return client.get("/api/admin/safety").json()


def test_message_is_delivered_and_both_sides_see_the_warning(client):
    _, conversation_id = setup(client)
    assert say(client, conversation_id, "Hello, I pay cash at the door")["warning"] is False
    assert say(client, conversation_id, "WhatsApp me please")["warning"] is True
    for email in ("guest@example.com", "host@example.com"):
        sign_in(client, email)
        messages = client.get(f"/api/conversations/{conversation_id}").json()["messages"]
        assert [(m["text"], m["warning"]) for m in messages] == [("Hello, I pay cash at the door", False), ("WhatsApp me please", True)]


def test_admin_sees_only_the_flagged_message(client):
    _, conversation_id = setup(client)
    say(client, conversation_id, "private: we are bringing grandma")
    sign_in(client, "host@example.com")
    say(client, conversation_id, "Send the deposit by Western Union")
    sign_in(client, "guest@example.com")
    say(client, conversation_id, "private: thank you")

    admin(client)
    response = client.get("/api/admin/safety")
    assert "private:" not in response.text
    [item] = response.json()["conversations"]
    [message] = item["messages"]
    assert message["text"] == "Send the deposit by Western Union"
    assert (message["from_role"], message["sender_email"]) == ("host", "host@example.com")
    assert "transfer_service" in message["reasons"]
    assert item["conversation_id"] == conversation_id
    # the queue does not open the conversation itself to the admin
    assert client.get(f"/api/conversations/{conversation_id}").status_code == 403


@pytest.mark.parametrize("who", [None, "guest@example.com", "host@example.com"])
def test_only_admins_see_the_queue_or_review(client, who):
    place_id, conversation_id = setup(client)
    say(client, conversation_id, "WhatsApp me")
    client.cookies.clear()
    if who:
        sign_in(client, who)
    expected = 403 if who else 401
    assert client.get("/api/admin/safety").status_code == expected
    assert client.post(f"/api/admin/safety/conversations/{conversation_id}/reviewed", json={"up_to": 999}).status_code == expected
    assert client.post(f"/api/admin/safety/listings/{place_id}/reviewed", json={"key": "x"}).status_code == expected


def test_reviewed_leaves_the_queue_but_a_later_message_returns(client):
    _, conversation_id = setup(client)
    say(client, conversation_id, "WhatsApp me")
    admin(client)
    [item] = queue(client)["conversations"]
    sign_in(client, "guest@example.com")
    say(client, conversation_id, "or pay in bitcoin")  # arrives after the admin loaded the page
    admin(client, "admin2@example.com")
    url = f"/api/admin/safety/conversations/{conversation_id}/reviewed"
    assert client.post(url, json={"up_to": item["up_to"]}).status_code == 204
    [left] = queue(client)["conversations"]
    assert [m["text"] for m in left["messages"]] == ["or pay in bitcoin"]
    assert client.post(url, json={"up_to": left["up_to"]}).status_code == 204
    assert queue(client)["conversations"] == []
    assert client.post("/api/admin/safety/conversations/999/reviewed", json={"up_to": 1}).status_code == 404
    # nothing happened to anyone: the message is still there for the two people
    sign_in(client, "guest@example.com")
    assert len(client.get(f"/api/conversations/{conversation_id}").json()["messages"]) == 2


def test_deleted_messages_take_their_flags(client):
    _, conversation_id = setup(client)
    say(client, conversation_id, "WhatsApp me")
    from app.db import SessionLocal
    from app.features.messages import Message

    with SessionLocal() as db:
        db.query(Message).delete()
        db.commit()
    admin(client)
    assert queue(client)["conversations"] == []


def _db():
    from app.db import SessionLocal

    return SessionLocal()


def _owner(client, email, days_old=60):
    from app.models import User

    account(client, email)
    with _db() as db:
        row = db.query(User).filter(User.email == email).one()
        row.created_at = datetime.now(timezone.utc) - timedelta(days=days_old)
        db.commit()
        return row.id


def _home(place_id, owner_id, price=100, about=None, photos=(), status="live", city="hama", kind="farm"):
    from app.models import Place

    with _db() as db:
        db.add(Place(id=place_id, position=1000, type=kind, city=city, price=price, max_guests=4, bedrooms=1,
                     name={"en": place_id}, where={}, about={"en": about} if about else {}, amenities=[],
                     photos=list(photos), status=status, owner_id=owner_id))
        db.commit()


def _listings(client):
    return {item["id"]: item for item in queue(client)["listings"]}


def _codes(item):
    return [r["code"] for r in item["reasons"]]


def test_price_far_below_others_in_the_same_city_and_type(client):
    owner = _owner(client, "a@example.com")
    for i, price in enumerate((100, 110, 120, 90)):
        _home(f"n{i}", owner if i == 0 else None, price, city="deir", kind="farm")
    _home("cheap", owner, 20, city="deir")
    _home("fair", owner, 60, city="deir")
    _home("lonely", owner, 5, city="deir", kind="chalet")  # nothing to compare with
    admin(client)
    found = _listings(client)
    assert set(found) == {"cheap"}
    assert _codes(found["cheap"]) == ["low_price"]
    assert found["cheap"]["owner_email"] == "a@example.com" and found["cheap"]["reasons"][0]["median"] == 100


TEXT = "A quiet stone house with a large garden, a shaded terrace and fresh spring water all day long."


def test_same_photos_or_text_across_owners_only(client):
    from app.storage import uploads_dir

    a, b = _owner(client, "a@example.com"), _owner(client, "b@example.com")
    for name, data in (("one.webp", b"same picture"), ("two.webp", b"same picture"), ("three.webp", b"another"), ("four.webp", b"another")):
        (uploads_dir() / name).write_bytes(data)
    _home("pa", a, photos=["one.webp"], about=TEXT)
    _home("pb", b, photos=["two.webp", "gone.webp"], about="  " + TEXT.upper() + " ")
    _home("own1", a, photos=["three.webp"], about=TEXT + " extra words here")
    _home("own2", a, photos=["four.webp"], about=TEXT + " extra words here")  # one owner copying himself is fine
    _home("short1", a, about="Nice house")
    _home("short2", b, about="Nice house")
    admin(client)
    found = _listings(client)
    assert set(found) == {"pa", "pb"}
    assert _codes(found["pa"]) == ["same_photos", "same_text"]
    assert found["pa"]["reasons"][0]["ids"] == ["pb"]


def test_many_listings_from_a_new_account(client):
    new, old = _owner(client, "new@example.com", days_old=1), _owner(client, "old@example.com", days_old=60)
    for i in range(5):
        _home(f"new{i}", new, city="hama")
        _home(f"old{i}", old, city="hama")
    admin(client)
    found = _listings(client)
    assert set(found) == {f"new{i}" for i in range(5)}
    assert _codes(found["new0"]) == ["new_account"] and found["new0"]["reasons"][0]["count"] == 5


def test_service_listings_are_checked_too(client):
    from app.features.services.models import ServiceListing

    owner = _owner(client, "a@example.com")
    with _db() as db:
        for i, price in enumerate((100, 100, 100, 100, 10)):
            db.add(ServiceListing(id=f"car{i}", service="test_service", owner_id=owner, city="hama", price=price,
                                  title={"en": f"car{i}"}, status="live"))
        db.commit()
    admin(client)
    found = _listings(client)
    assert set(found) == {"car4"} and found["car4"]["kind"] == "test_service"


def test_reviewed_listing_stays_hidden_until_something_changes(client):
    from app.models import Place

    owner = _owner(client, "a@example.com")
    for i in range(4):
        _home(f"n{i}", None, 100, city="deir")
    _home("cheap", owner, 20, city="deir")
    admin(client)
    item = _listings(client)["cheap"]
    url = "/api/admin/safety/listings/cheap/reviewed"
    assert client.post(url, json={"key": item["key"]}).status_code == 204
    assert client.post(url, json={"key": item["key"]}).status_code == 204  # twice is fine
    assert _listings(client) == {}
    with _db() as db:
        assert db.get(Place, "cheap").status == "live"  # no automatic punishment
        db.get(Place, "cheap").price = 10
        db.commit()
    assert set(_listings(client)) == {"cheap"}
    assert client.post("/api/admin/safety/listings/nowhere/reviewed", json={"key": "k"}).status_code == 404


def test_drafts_suspended_and_ownerless_listings_are_not_queued(client):
    owner = _owner(client, "a@example.com")
    for i in range(4):
        _home(f"n{i}", None, 100, city="deir")
    _home("draft", owner, 10, status="draft", city="deir")
    _home("off", owner, 10, status="suspended", city="deir")
    _home("nobody", None, 10, city="deir")
    admin(client)
    assert queue(client)["listings"] == []
