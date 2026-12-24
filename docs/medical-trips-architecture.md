# Medical trips: architecture

How the code on `feature/medical-trips` fits together. The build contract and the API list are in
[medical-trips.md](medical-trips.md).

## The pieces

One backend app, one database. `backend/app/features/medical_trips.py` is the orchestrator: it asks
stays and transport what is available and what it costs, and saves only ids and a price snapshot.
Modules in `app/features` are imported before the tables are created, and each `router` is added to
the app, so `main.py` is not edited for them.

```mermaid
flowchart LR
  UI["#/medical<br>MedicalTrip.jsx"] --> O["medical_trips.py<br>plan() / requests"]
  AS["assistant.py"] --> O
  ADM["#/medical-admin"] --> O
  O --> S["Stays<br>Place, with_totals()"]
  O --> T["Transport<br>transport.drivers()"]
  O --> DB[("medical_clinics<br>medical_trips")]
  DB -. "session events" .-> AL["medical_alerts.py"]
  AL --> N["trust.py / notify.py"]
  AC["account_data.py"] --> DB
  UI -. "links: the user books each part" .-> B["#/book and #/ride pages"]
```

| Part | How it connects |
|---|---|
| Orchestrator | `plan()` builds the whole trip and its cost. It is used by `GET /plan`, `POST /trips` and the assistant. |
| Stays | Reads `Place` and prices each candidate with `main.with_totals`, which calls `make_quote` and drops places that can't be booked for the dates. |
| Transport | Calls the `transport.drivers()` function directly (not over HTTP): live drivers who drive the route and have enough seats, cheapest first. It does not check a driver's dates, because a ride does not hold the driver's day. |
| Payment rule | Uses `services.bookings.split` to work out the online share of the stay and each ride. |
| Services list | `services/registry.py` has a `medical` entry (status `live`, pattern `trip`) that the Services page links to `#/medical`. It registers no listing attributes. |
| Accounts | The app's own `User`, `require_user` and `require_admin`. |
| Alerts | `medical_alerts.py` listens to database session events. `medical_trips.py` never calls it. |
| Assistant | Two tools, `search_clinics` and `propose_medical_trip`. |

Car rental, guides, events and the "Book a trip" planner are not used by medical trips.

## From choosing a treatment to the request

1. **Treatment.** `GET /api/medical/procedures` lists the procedures that at least one live clinic
   offers, with the lowest price and the shortest stay. The procedure keys and their names in four
   languages are fixed in the code (`PROCEDURES`).
2. **Clinic.** `GET /api/medical/clinics?procedure=` lists the live clinics. The page picks the first
   one if none is chosen.
3. **Details.** Arrival date, number of people (the page starts at 2) and airport (the page starts at
   Damascus; the API default is none). The choices are kept in the page address.
4. **Plan.** `GET /api/medical/plan` needs no sign-in and saves nothing. The page asks again after
   each change. `plan()` then:
   - checks the clinic, the procedure, the date and the number of people (1 to 30);
   - places the visit days from the clinic's `visit_days`, never on a Friday and never two on one day;
   - sets the end date: arrival plus `nights`, or later if the last visit needs it;
   - labels each day `arrive`, `visit`, `rest` or `depart`;
   - offers up to 3 live places in the clinic's city with room for the group, nearest first. The
     distance is measured from an approximate point for the clinic, made from its city and area;
   - offers up to 3 drivers each for arrival, departure and the clinic shuttle. Arrival and departure
     exist only when an airport is chosen, and the shuttle only when there are visit days;
   - selects the first choice of each part unless another id is sent, or `none` to skip the part;
   - lists in `missing` any wanted part with nothing available.
5. **Cost.**
   - `treatment` is the clinic's price for the procedure. It is not multiplied by the number of people.
   - `stay` is the place's total for the dates.
   - `shuttle` is the ride price x 2 x the number of visits.
   - `pay_now` is the booking share (10%) of the stay and of each ride. `pay_later` is the rest,
     including the whole treatment.
6. **Request.** `POST /api/medical/trips` needs a signed-in user, is rate limited and checks the
   phone number. The server runs `plan()` again, so prices from the browser are never used. The page
   sends a part with nothing selected as `none`. Under `accept_lock`, an identical open request
   (same user, trip, package and phone) returns the first one instead of making a second.
7. **Answer.** An admin confirms or declines on `#/medical-admin`. Only a `requested` trip can be
   answered, and confirming also requires that the start date has not passed and the clinic is still
   live. It does not re-check the stay, the drivers or the prices.

A medical trip request books and charges nothing. After sending, and under "My medical trips" while
the trip is `requested` or `confirmed` and its arrival date has not passed, the page shows links to `#/book/:id` and
`#/ride/:id` with dates and route filled in. The user sends each of those bookings separately, and
the trip does not record them.

```
requested --admin--> confirmed | declined
requested | confirmed --user, until the start date--> cancelled
```

Status changes are one conditional `update`, so a user's cancel and an admin's answer cannot
overwrite each other (the loser gets `not_pending`).

## Schema

No foreign keys: `user_id`, `clinic_id` and the ids inside `package` are plain values.

**`medical_clinics`** (`MedicalClinic`)

| Column | Type | Notes |
|---|---|---|
| `id` | text, primary key | `clinic-...` |
| `name`, `area`, `about` | JSON | text per language |
| `city` | text, indexed | |
| `status` | text | `live` or `hidden` |
| `procedures` | JSON list | `{key, price, nights, visit_days}`; price in USD; visit days are offsets from arrival |

A newly created table gets made-up demo clinics, except in production.

**`medical_trips`** (`MedicalTrip`)

| Column | Type | Notes |
|---|---|---|
| `reference` | text, primary key | `MED-` and 12 hex characters |
| `user_id` | integer, indexed | |
| `clinic_id`, `procedure` | text | |
| `start_date`, `end_date` | date | |
| `guests` | integer | |
| `phone` | text | |
| `package` | JSON | snapshot, below |
| `total` | float | USD |
| `status` | text | `requested`, `confirmed`, `declined`, `cancelled` |
| `created_at` | datetime | UTC |

`package` holds `city`, `clinic_name`, `airport`, `selected` (`stay_id`, `arrival_driver`,
`departure_driver`, `shuttle_driver`), `stay_name`, `cost` and `schedule`. It keeps the trip as it was
priced, even if the clinic is edited later.

Stays stay in the `places` table. Drivers are service listings with `service = "transport"`, with
their route prices in `attributes`.

## Alerts

| Event | Who is told |
|---|---|
| New request | every admin |
| Cancelled | every admin |
| Confirmed or declined | the user who asked |

The message holds only the trip reference, in English and Arabic: nothing about the treatment or the
clinic. It goes to the account's verified phone by WhatsApp, otherwise by email (not to the phone
typed on the request). A new trip is picked up on `after_flush`; a status change on `do_orm_execute`,
since a bulk `update` triggers no flush. Delivery uses the booking alerts' path: with the `log`
backend it is only logged; with a real provider it is queued in the same transaction and sent after
the commit. A failure while preparing an alert is logged and does not stop the trip.

## Assistant

- `search_clinics` returns clinics from `clinics_for()`.
- `propose_medical_trip` runs `plan()` with the default choices and shows a card whose link opens the
  builder with the clinic, procedure, date, people and airport filled in. It saves no request: the
  user sends it from the builder.
- The system prompt tells the model to give no medical advice and not to ask about health or records.
- Without the AI model, a message that matches medical keywords gets only a link to `#/medical`.

## Account data

- The data export includes the user's medical trips.
- An account can't be deleted while it has a `requested` or `confirmed` trip that has not ended.
- Deleting the account deletes its medical trip rows.

## Demo build

The browser-only demo has no medical trips: it hides the service and `/medical/` calls fail with
`demo_only`.
