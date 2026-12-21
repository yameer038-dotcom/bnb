"""BE5-03: a car, ride, tour or ticket request tells nobody (stays do): no alert to the provider, none to the guest."""
from _be5_env import make_client

from app.features import notify  # noqa: E402
from tests.helpers import account, book, live_place, sign_in  # noqa: E402
from tests.test_services import live_car, rent  # noqa: E402

with make_client() as client:
    account(client, "host@example.com")
    place_id = live_place(client)
    car_id = live_car(client)
    account(client, "guest@example.com", role="guest")

    notify.outbox.clear()
    book(client, place_id, start_in_days=10)
    stay_messages = len(notify.outbox)
    print("a stay request sends", stay_messages, "message(s) to the host")

    notify.outbox.clear()
    reference = rent(client, car_id, start=20, days=2).json()["reference"]
    print("a car request sends", len(notify.outbox), "message(s) to the provider")
    car_request_messages = len(notify.outbox)

    sign_in(client, "host@example.com")
    notify.outbox.clear()
    assert client.post(f"/api/services/requests/{reference}/accept").status_code == 200
    print("accepting the car request sends", len(notify.outbox), "message(s) to the guest")
    answer_messages = len(notify.outbox)

    assert stay_messages >= 1  # the baseline works
    assert car_request_messages >= 1, "the provider is never told about a new car/ride/tour/ticket request"
    assert answer_messages >= 1, "the guest is never told that the provider answered"
    print("PASS")
