from tests.helpers import account, book, live_place, sign_in


def setup(client):
    """A host with a live place, and a signed-in guest with a conversation about it."""
    account(client, "host@example.com")
    place_id = live_place(client)
    account(client, "guest@example.com", role="guest")
    assert book(client, place_id).status_code == 201  # messaging opens once the booking fee is paid
    conversation = client.post("/api/conversations", json={"place_id": place_id}).json()
    return place_id, conversation["id"]


def say(client, conversation_id, text):
    return client.post(f"/api/conversations/{conversation_id}/messages", json={"text": text})


def test_guest_starts_one_conversation_per_place(client):
    place_id, first = setup(client)
    again = client.post("/api/conversations", json={"place_id": place_id}).json()
    assert again["id"] == first
    assert (again["role"], again["other_name"], again["place_name"]) == ("guest", "host", {"en": "Test farm"})


def test_cannot_message_own_place_or_unknown_or_without_host(client):
    place_id, _ = setup(client)
    sign_in(client, "host@example.com")
    response = client.post("/api/conversations", json={"place_id": place_id})
    assert (response.status_code, response.json()["detail"]) == (400, "own_place")
    assert client.post("/api/conversations", json={"place_id": "nope"}).status_code == 404
    seeded = client.get("/api/places").json()
    no_host = next(p["id"] for p in seeded if p["id"] != place_id)
    response = client.post("/api/conversations", json={"place_id": no_host})
    assert (response.status_code, response.json()["detail"]) == (409, "no_host")


def test_must_be_signed_in(client):
    place_id, conversation_id = setup(client)
    client.cookies.clear()
    assert client.post("/api/conversations", json={"place_id": place_id}).status_code == 401
    assert client.get("/api/conversations").status_code == 401
    assert client.get(f"/api/conversations/{conversation_id}").status_code == 401
    assert say(client, conversation_id, "hi").status_code == 401


def test_both_sides_read_and_write_the_thread(client):
    _, conversation_id = setup(client)
    assert say(client, conversation_id, "Is the pool open?").status_code == 201
    sign_in(client, "host@example.com")
    assert say(client, conversation_id, "Yes, all summer.").status_code == 201

    thread = client.get(f"/api/conversations/{conversation_id}").json()
    assert thread["role"] == "host" and thread["other_name"] == "guest"
    assert [(m["text"], m["mine"]) for m in thread["messages"]] == [("Is the pool open?", False), ("Yes, all summer.", True)]

    sign_in(client, "guest@example.com")
    thread = client.get(f"/api/conversations/{conversation_id}").json()
    assert [m["mine"] for m in thread["messages"]] == [True, False]


def test_others_cannot_read_or_write(client):
    _, conversation_id = setup(client)
    say(client, conversation_id, "Hello there")
    account(client, "other@example.com")
    response = client.get(f"/api/conversations/{conversation_id}")
    assert (response.status_code, response.json()["detail"]) == (403, "not_yours")
    assert say(client, conversation_id, "sneaky").status_code == 403
    assert client.get("/api/conversations").json() == []
    assert client.get("/api/conversations/999").status_code == 404


def test_message_length(client):
    _, conversation_id = setup(client)
    for text in ("", "   \n ", "x" * 2001):
        response = say(client, conversation_id, text)
        assert (response.status_code, response.json()["detail"]) == (400, "message_length")
    assert say(client, conversation_id, "x" * 2000).status_code == 201
    assert say(client, conversation_id, "a").status_code == 201


def test_text_is_kept_as_typed(client):
    _, conversation_id = setup(client)
    text = "  <b>hi</b> & <script>alert(1)</script>\n"
    assert say(client, conversation_id, text).json()["text"] == text
    assert client.get(f"/api/conversations/{conversation_id}").json()["messages"][0]["text"] == text


def test_inbox_and_unread_counts(client):
    place_id, conversation_id = setup(client)
    # An empty conversation is not in the inbox.
    assert client.get("/api/conversations").json() == []
    say(client, conversation_id, "one")
    say(client, conversation_id, "two")
    assert client.get("/api/conversations/unread").json() == {"unread": 0}

    sign_in(client, "host@example.com")
    [item] = client.get("/api/conversations").json()
    assert (item["id"], item["role"], item["other_name"], item["last_text"], item["unread"]) == (
        conversation_id, "host", "guest", "two", 2)
    assert client.get("/api/conversations/unread").json() == {"unread": 2}

    # Opening the thread marks it read.
    client.get(f"/api/conversations/{conversation_id}")
    assert client.get("/api/conversations").json()[0]["unread"] == 0
    say(client, conversation_id, "reply")

    sign_in(client, "guest@example.com")
    assert client.get("/api/conversations").json()[0]["unread"] == 1
    assert client.get("/api/conversations/unread").json() == {"unread": 1}
    say(client, conversation_id, "thanks")  # writing counts as reading
    assert client.get("/api/conversations/unread").json() == {"unread": 0}


def test_inbox_lists_latest_first(client):
    account(client, "host@example.com")
    first_place = live_place(client)
    second_place = live_place(client)
    account(client, "guest@example.com", role="guest")
    book(client, first_place)
    book(client, second_place)
    a = client.post("/api/conversations", json={"place_id": first_place}).json()["id"]
    b = client.post("/api/conversations", json={"place_id": second_place}).json()["id"]
    say(client, a, "first")
    say(client, b, "second")
    assert [c["id"] for c in client.get("/api/conversations").json()] == [b, a]
    say(client, a, "again")
    assert [c["id"] for c in client.get("/api/conversations").json()] == [a, b]


def test_times_are_utc(client):
    _, conversation_id = setup(client)
    assert say(client, conversation_id, "hello").json()["created_at"].endswith("Z")
    assert client.get(f"/api/conversations/{conversation_id}").json()["messages"][0]["created_at"].endswith("Z")



# Messaging opens only after the 10% booking fee is paid.


def test_no_messages_before_paying(client):
    from tests.helpers import live_place

    account(client, "host@example.com")
    place_id = live_place(client)
    account(client, "guest@example.com", role="guest")
    response = client.post("/api/conversations", json={"place_id": place_id})
    assert (response.status_code, response.json()["detail"]) == (403, "pay_first")


def test_a_wallet_payment_opens_messages_once_confirmed(client):
    from tests.helpers import admin, live_place, wallet_book

    account(client, "host@example.com")
    place_id = live_place(client)
    account(client, "guest@example.com", role="guest")
    reference = wallet_book(client, place_id).json()["reference"]
    assert client.post("/api/conversations", json={"place_id": place_id}).json()["detail"] == "pay_first"
    admin(client)
    assert client.post(f"/api/admin/bookings/{reference}/payment", json={"status": "confirmed"}).status_code == 200
    sign_in(client, "guest@example.com")
    assert client.post("/api/conversations", json={"place_id": place_id}).status_code == 200


def test_a_cancelled_booking_closes_the_guests_side(client):
    place_id, conversation_id = setup(client)
    assert say(client, conversation_id, "hello").status_code == 201
    reference = client.get("/api/trips").json()[0]["reference"]
    assert client.post(f"/api/trips/{reference}/cancel").status_code == 200
    assert say(client, conversation_id, "still there?").json()["detail"] == "pay_first"
    assert client.get(f"/api/conversations/{conversation_id}").status_code == 200  # the old messages stay readable
