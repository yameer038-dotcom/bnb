"""Events: dates or every week, tickets, seats per date."""

from datetime import timedelta

from app.clock import syria_today
from tests.helpers import account, sign_in
from tests.test_more_services import host_id, listing

EVENT = {"category": "music", "time": "20:00", "hours": 3, "dates": [], "weekdays": [4], "first_day": None, "last_day": None,
         "tickets": {"standard": 10, "vip": 25}, "capacity": 5, "family": True}


def next_friday(after=1):
    day = syria_today() + timedelta(days=after)
    while day.weekday() != 4:
        day += timedelta(days=1)
    return day


def test_example_events_have_upcoming_dates(client):
    events = client.get("/api/events").json()
    assert len(events) >= 10
    assert all(e["upcoming"] and e["upcoming"][0]["date"] >= str(syria_today()) for e in events)
    firsts = [e["upcoming"][0]["date"] for e in events]
    assert firsts == sorted(firsts)  # soonest first
    assert all(set(e["title"]) == {"en", "ar", "fr", "de"} for e in events)


def test_weekly_and_one_off_dates(client):
    weekly = listing("events", EVENT, city="hama", price=10)
    friday = next_friday()
    found = client.get("/api/events", params={"city": "hama", "start": str(friday), "end": str(friday + timedelta(days=13))}).json()
    ours = next(e for e in found if e["id"] == weekly)
    assert [d["date"] for d in ours["upcoming"]] == [str(friday), str(friday + timedelta(days=7))]
    once = listing("events", {**EVENT, "weekdays": [], "dates": [str(friday + timedelta(days=2))]}, city="hama", price=10)
    assert [d["date"] for d in client.get(f"/api/events/{once}").json()["upcoming"]] == [str(friday + timedelta(days=2))]


def test_filters(client):
    adults = listing("events", {**EVENT, "family": False, "category": "food"}, city="homs", price=10)
    assert adults not in [e["id"] for e in client.get("/api/events", params={"family": "true"}).json()]
    assert adults in [e["id"] for e in client.get("/api/events", params={"category": "food", "city": "homs"}).json()]
    assert adults not in [e["id"] for e in client.get("/api/events", params={"category": "music"}).json()]


def test_ticket_quote_and_seats(client):
    event_id = listing("events", EVENT, city="hama", price=10)
    friday = str(next_friday())
    quote = client.post("/api/events/quote", json={"event_id": event_id, "date": friday, "tickets": {"standard": 2, "vip": 1}}).json()
    assert (quote["total"], quote["count"], quote["pay_now"], quote["seats_left"]) == (45, 3, 4.5, 5)
    account(client, "guest@example.com", role="guest")
    booked = client.post("/api/events/bookings", json={"event_id": event_id, "date": friday, "tickets": {"standard": 2, "vip": 1}, "pay_method": "card"})
    assert booked.status_code == 201 and booked.json()["total"] == 45
    left = next(d for d in client.get(f"/api/events/{event_id}").json()["upcoming"] if d["date"] == friday)
    assert left["seats_left"] == 2
    too_many = client.post("/api/events/quote", json={"event_id": event_id, "date": friday, "tickets": {"standard": 3}})
    assert (too_many.status_code, too_many.json()["detail"]) == (409, "not_enough_seats")


def test_ticket_errors(client):
    event_id = listing("events", EVENT, city="hama", price=10)
    friday = next_friday()
    base = {"event_id": event_id, "date": str(friday), "tickets": {"standard": 1}}
    assert client.post("/api/events/quote", json={**base, "date": str(friday + timedelta(days=1))}).json()["detail"] == "not_on_that_day"
    assert client.post("/api/events/quote", json={**base, "tickets": {"child": 1}}).json()["detail"] == "no_such_ticket"
    assert client.post("/api/events/quote", json={**base, "tickets": {"standard": 0}}).status_code == 422
    assert client.post("/api/events/quote", json={**base, "date": str(syria_today() - timedelta(days=7))}).json()["detail"] == "past_date"


def test_an_event_needs_dates_and_a_standard_ticket(client):
    account(client, "organizer@example.com")
    body = {**EVENT, "city": "damascus", "title": {"en": "Oud night"}}
    assert client.post("/api/provider/events", json={**body, "weekdays": []}).status_code == 422
    assert client.post("/api/provider/events", json={**body, "tickets": {"vip": 20}}).status_code == 422
    made = client.post("/api/provider/events", json=body).json()
    assert made["status"] == "draft" and made["price"] == 10
    assert client.post(f"/api/provider/events/{made['id']}/publish").json()["status"] == "live"
    assert made["id"] in [e["id"] for e in client.get("/api/events").json()]


def test_an_organizer_accepts_ticket_requests(client):
    account(client, "organizer@example.com")
    event_id = listing("events", EVENT, city="hama", price=10, owner=host_id(client))
    account(client, "guest@example.com", role="guest")
    ref = client.post("/api/events/bookings", json={"event_id": event_id, "date": str(next_friday()), "tickets": {"standard": 1}, "pay_method": "card"}).json()["reference"]
    sign_in(client, "organizer@example.com")
    assert client.post(f"/api/services/requests/{ref}/accept").status_code == 200
    item = next(r for r in client.get("/api/services/requests").json() if r["reference"] == ref)
    assert item["kind"] == "ticket" and item["details"]["tickets"] == {"standard": 1}


def test_the_assistant_finds_events_and_prepares_tickets(client, monkeypatch):
    from app.features import assistant
    from tests.test_assistant import ask, reply, text, tool

    event_id = listing("events", EVENT, city="hama", price=10)
    friday = str(next_friday())
    monkeypatch.setattr(assistant, "available", lambda: True)
    monkeypatch.setattr(assistant, "_allowed_today", lambda: True)
    monkeypatch.setattr(assistant.gemini, "provider", lambda: "anthropic")
    sent = []
    queue = [
        reply(tool("search_events", city="hama", category=None, start=friday, end=friday, family=False), stop="tool_use"),
        reply(tool("show_services", ids=[event_id]),
              tool("propose_tickets", event_id=event_id, date=friday, tickets={"standard": 2, "vip": 0, "child": 0}), stop="tool_use"),
        reply(text("Two tickets are ready.")),
    ]

    def model(messages):
        import json
        sent.append(json.loads(json.dumps(messages, default=str)))
        return queue.pop(0)

    monkeypatch.setattr(assistant, "ask_model", model)
    body = ask(client, "anything on in hama friday?")
    import json
    found = json.loads(sent[1][-1]["content"][0]["content"])["result"]["events"]
    assert event_id in [e["id"] for e in found]
    assert [s["id"] for s in body["services"]] == [event_id]
    assert body["drafts"][0]["total_usd"] == 20 and body["drafts"][0]["href"] == f"#/event/{event_id}?date={friday}&standard=2"
