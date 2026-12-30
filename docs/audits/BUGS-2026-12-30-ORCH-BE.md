# Bug hunt ORCH-BE: restaurants, orchestrator, plan changes, health routing

Scope: `git diff a1e049b..HEAD -- backend tools`. Folder: `.claude/worktrees/run-staging`, branch `feature/orchestrator`, commit dde9cf0.
Tools: TestClient repros on throw-away databases (`docs/audits/repro/ORCH-BE-*.py`, exit code 1 = bug present). No AI calls (fakes).
Backend tests: 897 passed (16 min). tools/code_check.py: 33 exhaustive-deps warnings (frontend, outside scope), 2 missing translation keys, 3 error codes without text.

Read: services/restaurants.py, registry.py, __init__.py, bookings.py, provider.py, demo_services.py (diff and loaders), trips.py (first part),
trip_agents.py, trip_builder.py, medical_agents.py, treatment_words.json, booking_rules.py, expiry.py, assistant.py (changed parts and the turn loop),
events.py (dates, seats, quote), tools/build_demo_data.py (diff), test_restaurants.py, test_plan_changes.py.

## Summary
High 2, Medium 6, Low 7. Decision/Suspected 1.
1. ORCH-BE-01 the half-hourly job declines other guests' table requests.
2. ORCH-BE-05 many health words still go to the AI service.
3. ORCH-BE-02 accept ignores seats, hours, closed days and time passed.
4. ORCH-BE-03 "we are 5 now" / "a day later" silently ignored.
5. ORCH-BE-04 two dinners become one booking.

## Confirmed bugs

### ORCH-BE-01 · High · Confirmed — accepted table makes the job decline other tables that day
Where: backend/app/expiry.py:55.
What happens: restaurant accepts a 13:00 table; at the next start or 30-minute run every other pending request of that day is `declined`, seats free. No one is told.
Repro: repro/ORCH-BE-01.py: "the other guest's 20:00 table (38 seats free) is now: declined".
Why: `bookings.py:200` got `"table"` added to the patterns that do not hold dates; `expire_stale` still has `("ride", "ticket")`.
Fix: `not in ("ride", "ticket", "table")`, preferably one constant shared by both files. Already declined rows stay declined.
Test to add: test_expiry_leaves_other_tables_of_the_day_pending.

### ORCH-BE-05 · High · Confirmed — health words reach the AI
Where: features/medical_agents.py:160-170 (used by trip_builder.py:158, trip_agents.py:344/352).
What happens: "dialysis in Damascus", "chemotherapy", "heart disease", "IVF", "surgeries", "hospitals", "عندي سرطان", "مرتي حامل", "غسيل كلى", "médecins", "cliniques", "grossesse", "Ärzte", "Kliniken", "schwangere", "Krebs" are sent to Gemini/Claude.
Repro: repro/ORCH-BE-05.py (21 of 23 sentences missed).
Why: short word list, exact singulars between `\b`; Ärzte normalises to "arzte", which is not listed.
Fix: add plurals/inflections (`hospitals?`, `surger(y|ies)`, `cliniques?`, `medecins?`, `kliniken?`, `arzte\w*`, `schwanger\w*`) and the missing subjects (cancer in ar/de, dialys\w*, chemo\w*, heart/kidney disease, IVF, pregnancy, medication, sick/ill/malade/krank, سرطان, حامل, كلى, سكري, قلب only next to عملية/مرض). A word list can never be complete: the screens should also say not to type health details here.
Test to add: parametrized test of these sentences against is_medical.

### ORCH-BE-02 · Medium · Confirmed — accept does not recheck the table
Where: features/services/bookings.py:178-203.
What happens: (a) seats lowered 40 to 10: two pending tables of 20 are both accepted; (b) that weekday now closed and opening moved to 18:00: a 12:00 table is accepted; (c) today's 12:00 table accepted at 22:45 (only a past date expires).
Repro: repro/ORCH-BE-02.py.
Why: for pattern "table" `decide` skips the date check and has nothing in its place.
Fix: on accept of a table, under the lock: refuse `not_at_that_time` if the date/time has passed or is outside slots/closed days, and `no_table` if accepted people at that time + this booking > seats (accepted only, so earlier pending requests cannot block each other).
Test to add: the three cases of the repro.

### ORCH-BE-03 · Medium · Confirmed — a change of date or group size is discarded
Where: features/trip_agents.py:367.
What happens: change "we are 5 now and arrive five days later": the model returns travellers 5 and the new start, the plan keeps 2 and the old date, no message. Picks and prices are then for the wrong party.
Repro: repro/ORCH-BE-03.py.
Why: only `["legs"]` of clean_trip is used, though CHANGE_RULES asks the model to set start_date and travellers when changed.
Fix: keep the whole trip; `start = date.fromisoformat(trip["start_date"])` if set, `people = trip["travellers"] or people` (the page must then take them from the planner event; check it does).
Test to add: the repro's two asserts.

### ORCH-BE-04 · Medium · Confirmed — repeated steps get the identical choice
Where: features/trip_agents.py `_tables` (218), also guides and events; `run` picks each step alone.
What happens: 4 nights, two dinners: both are restaurant-ex-001, same day, 19:00. Booking both returns one reference (the retry rule), so the second dinner does not exist.
Repro: repro/ORCH-BE-04.py.
Why: the Nth table step of a stay has the same window and options as the first; nothing excludes what earlier steps took.
Fix: give the Nth table/guide/event step of the same window the day after the previous one (or drop the previous pick's (id, date) from its options).
Test to add: two table steps have different (id, date, time).

### ORCH-BE-06 · Medium · Confirmed — ordinary words are taken for health words
Where: features/medical_agents.py:160-170.
What happens: "crown jewels", "Museum of Medicine (Bimaristan)", "spa treatment", "check up on our family", "laser show ... whitening", "بأعيادها" (contains عياده), "جامع سنان باشا", "bleaching sun", "Operation Palmyra": the trip reader answers 422 medical_request and the agents send the person to the medical side.
Repro: repro/ORCH-BE-06.py (9 of 9).
Why: `_treatments` counts the SHARED words (crown, bleaching) without TEETH; Arabic alternatives have no word start; generic words (medicine, treatment, operation) are listed.
Fix: in is_medical ignore "uncertain" treatment matches unless TEETH matches; require a word start (optional و/ب/ل/ال prefix) for Arabic; exclude the listed phrases. When fixing 05 and 06 together, prefer a false positive over sending health data, but keep these sights working.
Test to add: parametrized negatives.

### ORCH-BE-07 · Medium · Confirmed — "a house near restaurants" shows restaurants
Where: features/assistant.py:1082, 1104-1112 (the no-AI answer, also used on the free-tier limit).
Repro: repro/ORCH-BE-07.py (en, ar, fr all give "restaurants", as does "a chalet with dinner included").
Why: the stay-plus-near exception exists only for "medical".
Fix: apply it to "restaurants" too (and skip "restaurants" when a STAY_WORDS word is present with dinner/lunch).
Test to add: these sentences give None.

### ORCH-BE-09 · Medium · Confirmed — one account can block a restaurant for free
Where: features/services/restaurants.py:208-218.
What happens: one guest sends 3 requests of 20 for the same day and time (only the note differs); 60 of 60 seats are held for 48 hours at no cost; 20 requests an hour allow whole weeks.
Repro: repro/ORCH-BE-09.py.
Fix: one pending/accepted table per guest, restaurant, date and time (409 `already_asked`), and a small cap of pending tables per account.
Test to add: second request for the same slot with another note is refused.

### ORCH-BE-08 · Low · Confirmed — "cheaper" swallows the rest of a change
Where: features/trip_agents.py:357.
What happens: "add a dinner, somewhere cheaper": no dinner, the model is not asked, no message. "not cheaper" would also match.
Repro: repro/ORCH-BE-08.py.
Fix: use the rule only when the whole message is the "cheaper" request (anchored pattern, like LEAVE_OUT); otherwise ask the model.

### ORCH-BE-11 · Low · Confirmed — closing at midnight or later cannot be entered
Where: features/services/restaurants.py:58.
Repro: repro/ORCH-BE-11.py: opens 18:00 closes 00:00 gives 422 bad_hours.
Fix: read closes "00:00" as 24:00 in `_minutes` for closing times (slots, validator).

### ORCH-BE-12 · Low · Confirmed — badly typed legs give 500 (older code, reachable through the new route)
Where: features/trip_builder.py:102-109.
Repro: repro/ORCH-BE-12.py: nights "two", days "x", city ["homs"] all 500.
Fix: a safe int helper and `isinstance(leg.get("city"), str)`.

### ORCH-BE-13 · Low · Confirmed — `keep` shifts when a leg is dropped by cleaning
Where: features/trip_agents.py:349.
What happens: keep is zipped with the cleaned legs; a leg that cleaning drops (ride from a city to itself) moves every later choice, so the chosen stay is replaced. Needs such a leg in the sent plan.
Repro: repro/ORCH-BE-13.py.
Fix: clean each raw leg together with its keep entry.

### ORCH-BE-14 · Low · Confirmed — 21 to 30 travellers: table step is just "nothing"
Where: features/trip_agents.py:226 (restaurants take 20, the trip 30). No reason is given, so it looks as if the city has no restaurant.
Repro: repro/ORCH-BE-14.py. Fix: send a reason code with the step, or say the limit on the screen.

### ORCH-BE-15 · Low · Confirmed — events agent sees only 4 dates of a stay
Where: features/services/events.py:176 (`limit=4`), used by trip_agents.py:203.
What happens: 7-night stay, a nightly event, first 4 evenings sold out: the step is "nothing" though evenings 5 to 7 are free.
Repro: repro/ORCH-BE-15.py. Fix: in `_events`, take the dates with `event_out(..., leg["start"], last, limit=60)`.

## Suspected / needs the owner's decision
- ORCH-BE-10 (reproduced, maybe intended): seats are counted per half hour. 20 seats accept 20 at 19:00, 19:30 and 20:00, though the docstring says "how many people the restaurant takes at one time" (restaurants.py:88-95). If a meal lasts longer than 30 minutes, count overlapping slots (e.g. 90 minutes). repro/ORCH-BE-10.py.

## Passed
- repro/ORCH-BE-race.py: 12 simultaneous requests for 60 seats give exactly 3; 8 identical sends give one request.
- repro/ORCH-BE-existing-db.py: an older database starts fine (no new tables); it shows no restaurants until `python -m app.load_demo_services`, same as earlier services.
- Own listing refused; past, far, closed day, last slot, bad people/time refused; forged `keep` ids are ignored.

## Notes outside the diff (not tested)
- Smart search and the assistant do not call is_medical; the assistant handles medical on purpose. Decide whether "health words reach no AI" is meant to cover them.
- The assistant's propose_table turns people 0 into 2 (`or 2`).

## Weak or missing tests
- No test runs expire_stale over a table (would have caught 01), or accepts after a listing changed.
- Nothing tests today's times (`_now`) for quote or times.
- Health tests use only obvious words; no negatives.
- The change tests' fake model returns only `legs`, so 03 cannot show.

## Fix order
01 (one word), 05 with 06 (same function), 02, 03, 04, 09, 07, then the Low ones.

## Dismissed linter hits (in scope)
- `medical_request` has no message text (trip_builder.py:159): Journey.jsx:470 handles the code itself.
- `t.slice` missing key (demo.js:192): not a translation key.
