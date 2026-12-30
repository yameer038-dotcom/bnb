# Bug hunt ORCH-FE, 2026-12-30

**Scope:** `git diff a1e049b..HEAD -- frontend/src` (events and tables in the trip builder, plan changes, tracking, medical hand-over, restaurant pages, demo routes, translations).
**Folder:** `.claude/worktrees/run-staging`, branch `feature/orchestrator`, commit dde9cf0.
**Tools:** `tools/code_check.py` (ESLint 33 exhaustive-deps warnings, 1 translation-key hit, 3 error codes without text); `node --test` on tripTracking and tripSchedule: 7 pass. Repros run components with a small stand-in for React hooks (`repro/_orchfe.mjs`); no browser, no server, no AI.
**Read in full:** pages/Journey.jsx, pages/Restaurants.jsx, pages/ProviderRestaurants.jsx, pages/FamilyTrips.jsx, components/RestaurantParts.jsx, TripAgents.jsx, EventParts.jsx, ServiceRequest.jsx, tripTracking.js(+test), tripSchedule.js, agentRun.js, journeyLink.js, medicalAsk.js, drafts.js, familyGroup.js, the restaurant translations; the diff of every other changed file (demo.js, journey.js, styles.css, ...). Server side, for behaviour: restaurants.py, trip_agents.py, trip_builder.py, services/bookings.py.

## Summary

High 4, Medium 7, Low 3 confirmed; 1 suspected.

1. FE-01: a restaurant answer from the assistant crashes the page.
2. FE-02: "Choose another" walks into already sent steps; the screen then shows a choice that was never sent.
3. FE-06: "Make it cheaper" fills skipped steps and raises the total ($75 to $130).
4. FE-03: a replacement sent after a reload goes without the name of the person the trip is for.
5. FE-07: health words: the wrong text reaches the medical agents, and health words stay in localStorage.

Run any repro with `node docs/audits/repro/ORCH-FE-xx.mjs` (06: the backend Python). Each fails now.

## Confirmed bugs

### ORCH-FE-01 · High · Confirmed — restaurant listings in the assistant are drawn with the guide card and crash
Where: frontend/src/components/ServiceParts.jsx:95-98; used at pages/Assistant.jsx:261-266; DraftCard Assistant.jsx:104-119.
What happens: ask the assistant about restaurants or dinner (with AI, or without it: `_service_fallback` in assistant.py returns `services` of restaurants). `GuideCard` reads `guide.specialties.slice`, which a restaurant does not have, so the error box replaces the whole assistant page. A `propose_table` draft also reads "date · Full day", with no time.
Repro: `ORCH-FE-01.mjs` -> `FAIL GuideCard throws: Cannot read properties of undefined (reading 'slice')`.
Why: `ServiceListingCard` knows events and transport; everything else is treated as a guide.
Fix: `if (item.service === 'restaurants') return <RestaurantCard restaurant={item} query={query} />`; in DraftCard add a `restaurants` line `${draft.date} · ${draft.time}`.
Test to add: `assistant_cards_draw_every_service_kind` renders one item of each service.

### ORCH-FE-02 · High · Confirmed — after "Choose another" the page steps through sent bookings and lets them be re-chosen
Where: pages/Journey.jsx:512 (`next`), 578-586 (Step handlers); tripTracking.js:16-24.
What happens: two sent steps, step 1 declined. Replace and pick: the page opens step 2, already sent. Picking there changes `picks[1]` while `results[1].reference` stays, so review shows the new item "Sent" with the old reference; it is never sent. "Skip" there drops the pick of a live booking.
Repro: `ORCH-FE-02.mjs` -> `step 2 now shows "other-guide" as sent with SVC-2, which is the request for "accepted-guide"`.
Why: `next(index)` is always `index + 1`, and Step never looks at `journey.results`.
Fix: `next` goes to the first later step with no `results[i]?.reference` (else 'review'); for a sent index, Step shows it read-only (also reachable through the Timeline's jump).
Test to add: `replacing_a_step_never_reopens_a_sent_one`.

### ORCH-FE-03 · High · Confirmed — the replacement request forgets who the trip is for
Where: pages/Journey.jsx:443 (`other` state), 524-531 (`sendAll`).
What happens: trip sent "for someone else" (Lina). Hours later (reload) the host has declined; the replacement is sent with no `for_name`/`for_phone`: the new host expects the account holder, and Family trips files it under "me". `sentFor` is also overwritten with ''. Only trips started from "People you book for" keep the name.
Repro: `ORCH-FE-03.mjs` -> `the replacement was sent with for_name=undefined`.
Why: the typed name and phone live only in component state; the journey saves the name only, and `other` is not filled from it.
Fix: in `sendAll` save `forPerson: other.on ? { name: other.name, phone: other.phone } : null` in the journey (it already initialises `other`).
Test to add: `a_replacement_is_sent_for_the_same_person`.

### ORCH-FE-06 · High · Confirmed — a change to the plan books steps the person had skipped
Where: pages/Journey.jsx:487-491 (`changePlan`), 492-495; server trip_agents.py `run` (a step without `keep` gets a specialist).
What happens: stay chosen, guide skipped, "Make it cheaper". The page sends `keep: [stayId, null]`; the agents choose a guide. Total goes from $75 to $130, and "Send all" would request it. "No car" or any other change does the same.
Repro: `ORCH-FE-06.py` -> `FAIL before: $75.0 (guide skipped). After 'cheaper': steps [0, 1] chosen, $130.0`.
Why: null means both "skipped" and "choose one", and `takeTrip` replaces all picks.
Fix: send a marker for skipped steps (`keep[i] = 'skip'`) and let the server make no pick for them.
Test to add: `a_change_leaves_skipped_steps_skipped`.

### ORCH-FE-07 · Medium · Confirmed — health words: wrong text handed over, and left in storage
Where: pages/Journey.jsx:499-505 (`toMedical`), 469 (`setMedical`), 450-456 (journey saved on every change).
What happens: (a) on the review, the change "add a dentist appointment" routes to medical; `toMedical` hands over `journey.text` (the old trip, "Two nights in Hama"), so the medical agents never get the request, and the trip text is erased. (b) "I need dialysis..." typed in the trip box stays in `localStorage.journey` if the person presses Back or closes the tab at the hand-over (only the hand-over button or sign-out clears it).
Repro: `ORCH-FE-07.mjs` -> `the medical agents are given "Two nights in Hama"` and `localStorage "journey" holds: I need dialysis and a room in Hama`.
Why: one handler for both sources, and clearing happens only on the button.
Fix: `toMedical(words)` with `agents.change || journey.text`; as soon as the server says medical, move the words to `handOver` and `update({ text: '' })`. Better still, do not persist `text` until it has been read.
Test to add: `a_medical_change_hands_over_the_change` and `health_words_are_not_saved`.

### ORCH-FE-04 · Medium · Confirmed — skipping the replacement strands the sent trip
Where: pages/Journey.jsx:512, 604 (only `step: 'done'` shows Tracking), 619-621, 690.
What happens: "Choose another", nothing else is free (or the person changes their mind), "Skip": review with a disabled "Send all 0 requests", no tracking, no way back to it. "Another trip" is not there either.
Repro: `ORCH-FE-04.mjs` -> `review with a disabled "Send all 0 requests" button and no tracking`.
Why: `done` is only set by `sendAll`.
Fix: when a pick-or-skip leaves nothing to send and something is sent, set `step: 'done'`.
Test to add: `skipping_a_replacement_returns_to_tracking`.

### ORCH-FE-05 · Medium · Confirmed — a sent trip is wiped the day after it starts
Where: pages/Journey.jsx:42-45 (`loadJourney`).
What happens: on day 2 of the trip, opening the builder resets to the plan: references, picks and tracking are gone and the start moves a week ahead, ready to be sent again. A later step's refusal can no longer be replaced. The rule is older, but tracking now depends on the saved results.
Repro: `ORCH-FE-05.mjs` -> `step=plan, results={}, start moved to 2027-01-06`.
Why: the stale-draft rule does not ask whether anything was sent.
Fix: skip the reset when any `results[i].reference` exists (offer replacement only for steps still in the future).
Test to add: `a_sent_trip_survives_its_start_date`.

### ORCH-FE-08 · Medium · Confirmed — pick-up times stay on the step number
Where: pages/Journey.jsx:461 (`setLegs`), 494 (`takeTrip`), 327 and 532 (`times[index]`).
What happens: 05:00 set for an airport ride at step 2; a step before it is removed (by hand, or "no stay" to the agents): the ride is sent at the default 10:00, and another ride may get 05:00. The review does not show the time.
Repro: `ORCH-FE-08.mjs` -> `the 05:00 airport ride is step 1 now; its time is 10:00 (default)`.
Why: `picks` and `results` are reset when legs change, `times` is not.
Fix: keep the time on the leg, or reset/remap `times` in `setLegs`, `layOut`, `takeTrip`.
Test to add: `a_pickup_time_follows_its_ride`.

### ORCH-FE-09 · Medium · Confirmed — the restaurant step fails for more than 20 people
Where: pages/Journey.jsx:237-251.
What happens: with 21 to 30 travellers the search asks for 20, finds restaurants, then asks their times for the full group; the server refuses (`/times` has `le=MAX_PARTY`), one rejection fails `Promise.all`, and the step says "Please check the form and try again."
Repro: `ORCH-FE-09.mjs` -> that error.
Why: only the search is capped; the server's own agent skips such groups (trip_agents.py `_tables`).
Fix: `if (travellers > 20) done([])` (with a "too many for one table" note).
Test to add: `a_large_group_gets_no_tables_not_an_error`.

### ORCH-FE-10 · Medium · Confirmed — restaurants have no name in two lookup tables, in all four languages
Where: i18n/features/services.js (`svc.tags`), compact.js (`hc.tiles`); read at Requests.jsx:23, HostingHome.jsx:207 and 290, Admin.jsx:245, HomeSearch.jsx:110, 158, 179.
What happens: table requests carry an empty tag on My bookings, the hosting home and admin. Searching "restaurant damascus" on the home box gives a result titled "in Damascus" (without a city, no title).
Repro: `ORCH-FE-10.mjs` -> 8 FAIL lines (`t.svc.tags.restaurants` and `t.hc.tiles.restaurants` undefined).
Fix: add `restaurants` to both objects in en, ar, fr, de; rebuild the bundles.
Test to add: `every_live_service_has_a_tag_and_a_tile`.

### ORCH-FE-12 · Medium · Confirmed — tracking says "waiting" for a refused payment
Where: tripTracking.js:7-11; pages/Journey.jsx:381-385.
What happens: a wallet number the admin rejected leaves status `pending`; the trip shows "Waiting for an answer", though nothing will happen until the guest sends the number again (the UX-01 pattern, in the new list).
Repro: `ORCH-FE-12.mjs` -> `row = {"index":0,"reference":"SVC-1","status":"pending"}`.
Fix: carry `payment_status` in the row; for 'rejected' show that and link to `#/bookings`.
Test to add: `a_rejected_payment_is_not_waiting`.

### ORCH-FE-11 · Low · Confirmed — Family trips calls a table an event
Where: pages/FamilyTrips.jsx:106-113.
What happens: the step, and the WhatsApp text sent to the relative, read "Event: Old House" for a dinner reservation.
Repro: `ORCH-FE-11.mjs` -> `the step reads "Event: Old House"`.
Fix: a `g.table` text ("Table at {name}") in four languages and a `restaurants` branch.
Test to add: `a_table_is_labelled_as_a_table`.

### ORCH-FE-13 · Low · Confirmed — the people box on a restaurant page cannot be cleared
Where: pages/Restaurants.jsx:141.
What happens: backspace over "2" shows "1" at once; typing "4" gives 14, and times and the request are for 14.
Repro: `ORCH-FE-13.mjs` -> `the box shows 14`.
Fix: allow '' while typing and clamp on blur, as Journey's number boxes do.
Test to add: `people_can_be_retyped`.

### ORCH-FE-14 · Low · Confirmed (trace) — the demo's restaurants differ from the server
Where: demo.js:189-196 and 312-319; server restaurants.py `times_open`, `restaurants`.
What happens: the demo ignores the `day` filter (closed restaurants are listed), offers times already past today and times on past days, and accepts parties above 20 when seats allow. The server does none of these.
Fix: filter the list with `!p.day || tableTimes(r, p.day).length`; in `tableTimes` drop past days and past times; cap people at 20.
Test to add: `demo_table_times_match_the_server`.

## Suspected

### ORCH-FE-15 · Low · Suspected — the agents can pick the host who said no
`declined` is used only to filter Step's list (Journey.jsx:262). After a replacement leaves nothing sent, "Change something" or "Let the agents choose" does not send it (`askAgents`, line 483), so the refusing listing can be picked again. Proof needed: a server run after a decline where that listing is still the cheapest.

## Weak or missing tests
- `tripTracking.test.js` covers the helpers only; nothing tests Journey's replace, change, send or hand-over flows (FE-02 to 08).
- `tripSchedule.cases.json` gained an event case but no `table` leg, so the two schedules are not held together for tables there.
- Nothing renders restaurant items in the assistant (FE-01) or checks names per service (FE-10).

## Dismissed linter hits
- demo.js:192 `t.slice` "missing key": `t` is a time string, not the translations.
- `medical_request` without a message: both callers in the trip builder turn it into the hand-over screen.
- The exhaustive-deps warnings listed are not in changed code that misbehaves (keys are serialised on purpose in useChoices and Restaurants).

## Fix order
1. FE-01 (crash, a two-line change).
2. FE-02, 04, 05, 03 together: they are one job, "a sent trip is a different state from a draft" (lock sent steps, keep it, keep who it is for).
3. FE-06 and FE-08 (change the plan), then FE-07.
4. FE-10, 09, 12, then the Low ones.
