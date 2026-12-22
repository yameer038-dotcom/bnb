# Known issues

The running list. The app-auditor reads this first, so it does not report the same thing twice.
Status: `open`, `fixed`, `partly fixed` (see the Fixed section for what is left), `accepted` (we chose to live with it), `decision` (the owner has to choose first).
Details and fixes: `AUDIT-2026-12-19.md` (first, quick audit) and `AUDIT-2026-12-19-2.md` (full audit, commit f4fe567).
"Last seen" is the last audit that confirmed the item is still there.

| ID | Title | Severity | Status | First seen | Last seen |
|---|---|---|---|---|---|
| OPS-01 | Nothing can send codes or messages (log only) | Critical | partly fixed | 2026-12-19 | 2026-12-19 (2) |
| OPS-02 | Demo data and a known-password script can reach production | High | fixed | 2026-12-19 | 2026-12-19 (2) |
| OPS-03 | A failed alert turns a saved booking into an error 500 | High | fixed | 2026-12-19 (2) | 2026-12-19 (2) |
| OPS-04 | Docker image cannot write photo folders; they are outside the /data volume | High | partly fixed | 2026-12-19 (2) | 2026-12-19 (2) |
| SEC-04 | Trip-builder reader: no sign-in, no limit, paid AI | High | fixed | 2026-12-19 (2) | 2026-12-19 (2) |
| MON-03 | No maximum stay length: one request can pin the server | High | fixed | 2026-12-19 (2) | 2026-12-19 (2) |
| PRIV-04 | .dockerignore does not exclude backend/private (ID photos) | High | fixed | 2026-12-19 (2) | 2026-12-19 (2) |
| PROD-04 | Guests can book without an account and are then stuck | High | fixed | 2026-12-19 (2) | 2026-12-19 (2) |
| LEGAL-01 | No privacy policy or terms | High | partly fixed | 2026-12-19 | 2026-12-19 (2) |
| PRIV-01 | ID photo deletion runs only when an admin opens the queue (also: old sessions, codes, login failures never deleted) | High | fixed | 2026-12-19 | 2026-12-19 (2) |
| MON-01 | Three different cancellation rules shown or applied | High | fixed | 2026-12-19 | 2026-12-19 (2) |
| PERF-01 | One 950 KB script file (273 KB gzip) | High | fixed | 2026-12-19 | 2026-12-19 (2) |
| MON-02 | Unanswered ticket requests hold seats forever | Medium | fixed | 2026-12-19 | 2026-12-19 (2) |
| MON-04 | Pending requests never close; hosts can accept past dates | Medium | fixed | 2026-12-19 (2) | 2026-12-19 (2) |
| MON-05 | A retry after a lost answer makes a duplicate booking | Medium | fixed | 2026-12-19 (2) | 2026-12-19 (2) |
| MON-06 | A host can book and review their own listing | Medium | fixed | 2026-12-19 (2) | 2026-12-19 (2) |
| MON-07 | Same wallet transaction number reusable on any bookings | Medium | fixed | 2026-12-19 (2) | 2026-12-19 (2) |
| UX-01 | A rejected payment is a dead end and looks like "waiting" | Medium | fixed | 2026-12-19 (2) | 2026-12-19 (2) |
| UX-02 | Family trips shows "no trips" when the server fails | Medium | fixed | 2026-12-19 (2) | 2026-12-19 (2) |
| UX-03 | Multi-day car rentals vanish from Family trips on day one | Medium | fixed | 2026-12-19 (2) | 2026-12-19 (2) |
| TRUST-02 | A host whose tick was removed has no way back | Medium | fixed | 2026-12-19 (2) | 2026-12-19 (2) |
| TRUST-01 | Expired or reset tick leaves listings live | Medium | decision (D3) | 2026-12-19 | 2026-12-19 (2) |
| PROD-05 | Admins cannot hide a car, driver, guide or event; reports only for homes | Medium | fixed | 2026-12-19 (2) | 2026-12-19 (2) |
| SEC-05 | Anyone can lock a person out of their account (login limit by email only) | Medium | fixed | 2026-12-19 (2) | 2026-12-19 (2) |
| SEC-06 | No limits on sign-up, anonymous booking, call-slot hoarding | Medium | fixed | 2026-12-19 (2) | 2026-12-19 (2) |
| PRIV-05 | Uploaded place photos keep GPS data | Medium | fixed | 2026-12-19 (2) | 2026-12-19 (2) |
| LEGAL-02 | No account deletion, data export or password change | Medium | fixed | 2026-12-19 (2) | 2026-12-19 (2) |
| PERF-05 | Google Fonts stylesheet blocks first paint (and privacy) | Medium | fixed | 2026-12-19 (2) | 2026-12-19 (2) |
| PERF-06 | Host photos served at original size | Medium | fixed | 2026-12-19 (2) | 2026-12-19 (2) |
| OPS-05 | Assistant has no circuit breaker when the AI is slow or down | Medium | fixed | 2026-12-19 (2) | 2026-12-19 (2) |
| PRIV-02 | Relatives' names and phones stay in the browser | Medium | fixed | 2026-12-19 | 2026-12-19 (2) |
| PRIV-03 | Assistant chats are never deleted | Medium | fixed | 2026-12-19 | 2026-12-19 (2) |
| SEC-01 | AI limits are one shared in-memory counter | Medium | partly fixed | 2026-12-19 | 2026-12-19 (2) |
| SEC-02 | No security headers; Secure cookies only if set | Medium | fixed | 2026-12-19 | 2026-12-19 (2) |
| PERF-02 | Whole places list in one uncompressed response | Medium | partly fixed | 2026-12-19 | 2026-12-19 (2) |
| DATA-01 | No database migrations; SQLite | Medium | decision (D5) | 2026-12-19 | 2026-12-19 (2) |
| I18N-01 | French and German not reviewed by a native speaker | Medium | open | 2026-12-19 | 2026-12-19 (2) |
| TEST-01 | No tests of screens or journeys | Medium | partly fixed | 2026-12-19 | 2026-12-19 (2) |
| PROD-01 | Shared links show no preview | Medium | open | 2026-12-19 | 2026-12-19 (2) |
| PROD-02 | Only stays can be reviewed | Medium | open | 2026-12-19 | 2026-12-19 (2) |
| MON-08 | Two simultaneous accepts could double-book (suspected) | Low | fixed | 2026-12-19 (2) | 2026-12-19 (2) |
| MON-09 | "Today" is the server's date, not Syria's | Low | fixed | 2026-12-19 (2) | 2026-12-19 (2) |
| SEC-07 | /docs and /openapi.json are public | Low | fixed | 2026-12-19 (2) | 2026-12-19 (2) |
| SEC-08 | Listing text reaches the assistant as if instructions (suspected) | Low | fixed | 2026-12-19 (2) | 2026-12-19 (2) |
| A11Y-01 | Filter panel: no focus trap or focus return (Escape works) | Low | fixed | 2026-12-19 (2) | 2026-12-19 (2) |
| UX-04 | Duplicate price rows, lost assistant text, "Is the server running?", admin count misses services | Low | fixed | 2026-12-19 (2) | 2026-12-19 (2) |
| SEC-03 | ID photos unencrypted at rest | Low | open (suspected) | 2026-12-19 | 2026-12-19 (2) |
| PERF-03 | Extra queries per host when building lists | Low | fixed | 2026-12-19 | 2026-12-19 (2) |
| PERF-04 | 22 list endpoints with no limit | Low | fixed | 2026-12-19 | 2026-12-19 (2) |
| DEP-01 | Packages not pinned; no security audit in CI | Low | fixed | 2026-12-19 | 2026-12-19 (2) |
| CODE-01 | Long files; "for someone else" written four times | Low | open | 2026-12-19 | 2026-12-19 (2) |
| PROD-03 | No calendar (iCal) sync | Low | open | 2026-12-19 | 2026-12-19 (2) |
| E2E-01 | An unknown #/ address shows "Loading…" for ever instead of "page not found" | Low | fixed | 2026-12-20 | 2026-12-20 |
| E2E-15 | Every per-address limit could be skipped with a made-up X-Forwarded-For header (Docker image) | High | fixed | 2026-12-20 | 2026-12-20 |
| E2E-08 | Publishing a first guide or driver took the tick off all the host's homes and cars | High | fixed | 2026-12-20 | 2026-12-20 |
| E2E-03 | Saving a draft home before choosing a type and city gave an error 500 | High | fixed | 2026-12-20 | 2026-12-20 |
| E2E-02 | House rules promised "half back"; the server gives the whole fee or nothing | High | fixed | 2026-12-20 | 2026-12-20 |
| E2E-06 | A host could not take a home offline | Medium | fixed | 2026-12-20 | 2026-12-20 |
| E2E-07 | Phones had no "Report this listing", "Ask us" or fee note on the place page | Medium | fixed | 2026-12-20 | 2026-12-20 |
| E2E-04 | Car rentals had no limit on how far ahead; rides and guides one year, stays two | Medium | fixed | 2026-12-20 | 2026-12-20 |
| E2E-05 | Trip builder JavaScript error when leaving the plan while its map moved | Low | fixed | 2026-12-20 | 2026-12-20 |
| E2E-09 | The account menu did not close with Escape | Low | fixed | 2026-12-20 | 2026-12-20 |
| E2E-10 | Event ticket buttons were named only "+" and "-" | Low | fixed | 2026-12-20 | 2026-12-20 |
| E2E-11 | Long photo credits ran off the screen on phones | Low | fixed | 2026-12-20 | 2026-12-20 |
| E2E-12 | The admin overview showed raw role keys | Low | fixed | 2026-12-20 | 2026-12-20 |
| E2E-13 | Arabic pages mixed two kinds of digits and two month names | Low | fixed | 2026-12-20 | 2026-12-20 |
| E2E-14 | Without the AI, the assistant answered car and guide questions with houses | Low | fixed | 2026-12-20 | 2026-12-20 |

## Decisions

Chosen on 2026-12-20 so that the High items could be fixed; each is easy to change. Say so if you decide otherwise.

- **D1** (cancellation) **chosen:** one rule per home, picked by the host (Flexible 1 day, Moderate 5, Firm 14 days before), kept on the booking; cars, rides, tours and tickets use Moderate. Still open: how a refund of the 10% fee reaches the guest (nothing moves money yet).
- **D2** The support WhatsApp number (`SUPPORT_WHATSAPP` in `backend/.env`). Still open.
- **D3** What happens to listings when a tick expires or is reset. Still open (TRUST-01).
- **D4** (messages) **chosen:** email by SMTP, WhatsApp by the Cloud API, SMS by a webhook; the live site refuses to start without one. Still open: which provider and account, and a WhatsApp template.
- **D5** Where the real server and database live, and who backs them up. Still open (DATA-01).
- **D6** Whether event organizers need the tick. Still open (accepted for now).
- **D7** (privacy policy and terms) **chosen:** a draft in four languages, written from what the app really does, marked as a draft on the page. Still open: the owner and someone who knows the rules that apply must read it, and fill in the operator name, contact and governing law.
- **D8** (guests without an account) **chosen:** booking needs an account (the recommended option). Still open: requiring a confirmed phone first, which needs a working sender.

## Accepted

- Payments are simulated (decided: stays simulated until the owner says otherwise). Because of this, "card" costs nothing: MON-06 and the messages gate are only as strong as the real payment will make them.
- Event organizers do not need the tick yet (the trust plan covers homes, cars, drivers and guides).
- The Gemini key was pasted in a chat once: it must be replaced with a new one (owner's action, not a code fix).
- The Gemini free plan allows about 15 calls a minute: a paid plan is needed for real traffic.

## Fixed

The 2026-12-20 bug hunt (BE1, BE2, FE1, FE2) confirmed 42 bugs (8 + 12 + 11 + 11); the handoff says all were fixed in `57f41e3` (see `docs/HANDOFF-2026-12-20.md`). Audit items fixed since:

- **MON-09** `backend/app/clock.py`: `syria_today()` (UTC+3) replaces the server's date everywhere.
- **MON-08** accepting a request now checks the dates and saves under one lock (`availability.accept_lock`) plus a row lock; test with two simultaneous accepts.
- **SEC-07** `API_DOCS=off` hides `/docs`, `/redoc`, `/openapi.json`; the Dockerfile sets it.
- **SEC-08** tool results go to the assistant inside a notice that listing text is data, with texts cut at 600 characters.
- **A11Y-01** the filter panel keeps Tab inside and returns focus to its button (`frontend/src/focusTrap.js`, tested).
- **UX-04** duplicate price rows removed, assistant text restored on failure, calmer generic error in four languages, admin "payments to check" counts services.
- **PERF-03** a host's tick and first name are looked up once per request, not once per place.
- **PERF-04** every list endpoint is capped at `MAX_ROWS` (500, `backend/app/limits.py`); `/api/places` is left as it is (PERF-02).
- **DEP-01** direct Python packages pinned to the tested versions; weekly `.github/workflows/audit.yml` (npm blocks on high, pip-audit only warns). Not done: pinning packages that the direct ones pull in.

The Medium batch (2026-12-19):

- **MON-05, MON-06, MON-07** `backend/app/booking_rules.py`: nobody books or reviews their own listing (`own_listing`); a wallet transfer number cannot be reused by another person (`transaction_used`) but its owner can reuse it, because the trip builder pays several legs with one transfer; sending the exact same pending request twice returns the first. Not done: the admin list does not yet show "this number is used on N bookings".
- **MON-02, MON-04** `backend/app/expiry.py`: a pending request expires after 48 hours or when its first day passes (status `expired`, seats come back at once); a request whose dates were taken by an accepted one is declined by the background job. A wallet payment still waiting for an admin check does not expire by age. The job runs at start and every 30 minutes. Nobody is told yet (OPS-01).
- **UX-01** a rejected wallet payment shows a red note and lets the guest send the transfer number again (`PUT /api/trips/{ref}/payment`, stays and services).
- **UX-02, UX-03** Family trips says when loading failed and keeps the last good list; car rentals stay until their last day (`frontend/src/familyGroup.js`, tested).
- **TRUST-02** an admin can press "Allow a new request" for a removed host (`POST /api/admin/verifications/{id}/reopen`); approving restores the listings that went offline.
- **PROD-05** (partly) admins can hide and restore cars, drivers, guides and events (Admin > Places). Not done: guests still cannot report anything except homes, and a restored listing goes back to draft (the host publishes it again).
- **SEC-01** (partly) `backend/app/ratelimit.py`: assistant 40 messages an hour per account and 80 per address, smart search 60 an hour per address, on top of the daily total. Counted in memory per server process: shared storage is needed once there is more than one process (D5).
- **SEC-02** security headers on every answer (no framing, no sniffing, referrer policy, a content policy limited to rules that cannot break pages, HSTS when `SECURE_COOKIES=1`); `APP_ENV=production` refuses to start without `SECURE_COOKIES=1`. A full content security policy is not set because it could not be tried in a browser here.
- **SEC-05** login locks count failures per email and address (5), per email overall (20), and per address (30 an hour), so a stranger cannot lock the owner out.
- **SEC-06** (partly) sign-up 20 an hour per address, bookings 20 an hour per account and 40 per address, call-slot picks 10 a day. Not done: email confirmation, and releasing a call slot a host never used.
- **PRIV-02** signing out clears relatives and the trip plan from the browser. **PRIV-03** assistant chats are deleted 90 days after their last message. **PRIV-05** every new photo is saved again without its hidden data (GPS, time, phone), upright.
- **LEGAL-02** (partly) change password (ends other sessions), download my data (JSON), delete my account (refused while bookings are open; keeps bookings without names; takes unbooked listings away). Not done: change email, list and end sessions, wording for the privacy policy (D7).
- **PERF-02** (partly) answers over 1 KB are compressed. Not done: the map still loads every place. **PERF-05** the font is served by us (`@fontsource/readex-pro`), no request to Google. **PERF-06** (partly) new photos get a 1600 px and a 400 px copy and are cached for a year; photos uploaded before this change stay as they were.
- **OPS-05** one memory of AI failures (60 seconds) shared by the assistant, smart search and the trip reader, a 20 second budget per assistant answer, and the browser stops waiting after 25 seconds.
- `pillow==13.0.0` is now a Python requirement; `@fontsource/readex-pro` a frontend dependency.

The High batch (2026-12-20):

- **MON-03** a stay is at most 90 nights (`stay_too_long`) and starts at most two years ahead (`too_far_ahead`), in quotes, bookings and dated searches; a year-9999 date now answers in milliseconds.
- **SEC-04** the trip reader allows 10 requests an hour per address, 30 a day per account and 500 a day for the whole site (then it says "build it by hand"); it also honours the shared AI cool-down.
- **OPS-02** `APP_ENV=production` starts the database empty (no example places, cars, drivers, guides, events) and makes `demo_accounts`, `load_demo_places`, `load_demo_cars` and `load_demo_services` refuse to run (removing demo data is still allowed).
- **PRIV-04** `.dockerignore` excludes `**/private`, database side files, `.env.*` and `dist-demo`; a test checks it.
- **PRIV-01** one background job (start and every 30 minutes) deletes ID photos 30 days after the decision, finished sessions, expired codes and old login failures; no screen has to be opened.
- **OPS-03** (partly) a failed alert is logged and never raised, so a saved booking is never turned into an error; with a real provider alerts are sent in the background so the guest does not wait. Not done: an outbox table with retries, and nothing can be sent at all until OPS-01 (D4).
- **OPS-04** (partly) the image keeps place photos in `/data/uploads` and ID photos in `/data/private` (inside the volume, owned by the app user); `docs/deploy.md` lists the settings and the backup rule; a new CI job builds the image, checks that it holds no ID photos or database, starts it with an empty volume and checks it answers. **The image has still never been built here (no Docker on this machine): the CI job will be its first test.**
- **PERF-01** (partly) every page loads when first visited and the map library loads with the map: the first script went from 969 KB (280 KB compressed) to 607 KB (185 KB). The service worker now saves every page file at install so the app still opens offline. Not done: the four languages are still all in the first script (about a third of it); loading only the chosen language changes how every screen gets its text and needs a browser test.
- Tests now use Syria's date, like the app (they failed in the hours when this computer's date and Syria's differ).

The four decision items (2026-12-20, using the recommended option of each decision, see Decisions):

- **OPS-01** (partly) `backend/app/features/notify.py`: `NOTIFY_BACKEND=live` sends email (SMTP), WhatsApp (Cloud API, with an optional template) and SMS (webhook); the log never holds the text; the app refuses to start with `APP_ENV=production` unless live with one channel set up; a code that cannot be sent answers `cannot_send`; booking alerts are tried up to four times in the background. Tested with fake providers only. Not done: a real account (decision), a WhatsApp template approved by Meta, an outbox table that survives a restart.
- **MON-01** one rule per booking (`backend/app/booking_rules.py`): the home's rule when booked, kept even if the host changes it later; the server tells the screens (`refundable_now`); the old 7-day sentence is gone. Refunds themselves are still not built (nothing moves money).
- **PROD-04** every booking route answers `401 sign_in` without an account; the pages show a note with sign-in and sign-up links that bring the guest back to the same page (`?next=`). Not done: a confirmed phone before booking.
- **LEGAL-01** (partly) draft privacy policy and terms in four languages at `#/privacy` and `#/terms`, linked from the footer; sign-up needs a tick and records the accepted version and time; ID photos need the host's consent first (recorded). Still a draft: needs the owner's and a lawyer's review, the operator's name and contact, and the governing law.

The app-tester's first run (2026-12-20, report `docs/audits/TEST-2026-12-20.md`) found E2E-02 to E2E-15; all are fixed, each with the end-to-end test that found it (its expected-failure mark removed) and, for the server ones, a backend test:

- **E2E-15** the image no longer believes `X-Forwarded-For` from anyone: `FORWARDED_ALLOW_IPS` (default `127.0.0.1`) must name the host's proxy (`docs/deploy.md`).
- **E2E-08** a verified host who adds a guide or driver keeps the tick on what was checked (`kept_offers`); only the new offer waits for its proofs.
- **E2E-03** a draft keeps an empty type and city until chosen; publishing still needs both. **E2E-06** `POST /api/host/places/{id}/unpublish` and a "Hide from guests" button.
- **E2E-02** the house rules now say exactly what the server does (the 10% fee back up to 1, 5 or 14 days before, then not). **E2E-04** one furthest date (730 days, `booking_rules.MAX_DAYS_AHEAD`) for stays, cars, rides and tours.
- **E2E-07** the fee note, "Ask us" and "Report" also show on phones. **E2E-14** without the AI, words for cars, drivers, guides and events show those, not houses.
- Low: E2E-01 a "page not found" screen; E2E-05 no map animation; E2E-09 Escape closes the account menu; E2E-10 ticket buttons named by ticket; E2E-11 credits wrap; E2E-12 role names in four languages; E2E-13 one Arabic date and number style everywhere (Syrian months, Western digits, like the prices: the trust screens used to show ٣).

End-to-end tests (2026-12-20): **TEST-01** (partly) Playwright runs the real app in a real browser (desktop and phone) against a throw-away server (`tools/test_server.py`): 13 journeys in guest, host and admin mode, each failing on any JavaScript error or server error. `npm run e2e` in `frontend/`; the `app-tester` agent (`/apptest`) extends them. **E2E-01** was found by them (marked as a known failure in `e2e/guest.spec.js`).

Without needing any decision (2026-12-20, after the app tester):

- **OPS-03** alerts are saved in a `message_queue` table before they are sent and tried up to 6 times (after 30 s, 2 min, 8 min, 32 min, 2 h) by a loop that runs every 30 seconds, so a restart or a provider outage loses nothing; sent messages lose their text at once and are forgotten after 2 days.
- **PERF-01** only the chosen language is downloaded: a visitor now fetches about 132 KB compressed for the first page (the main script 108 KB plus one language 24 KB), where it was 280 KB at the start of the audit. The language texts are built from `i18n/features/*.js` into `i18n/bundles/` by an npm pre-step (see `docs/FEATURES.md`).
- **PROD-05** guests can report cars, drivers, guides and events (`POST /api/listings/{id}/report`, a "Report this listing" box on each page); the admin report list shows what kind of listing it is and can hide it.
- **LEGAL-02** change email (needs the password, signs out the other browsers, tells the old address) and "where you are signed in" (list, sign out one, sign out all others).
- **SEC-06** a call time a host picked and never sent is given back to the others after 48 hours.
- **PERF-06** `python -m app.clean_photos` converts photos uploaded before uploads were cleaned (also removes their GPS data); safe to run again.
- Still open from the "partly fixed" list: SEC-01 (limits shared between server processes, needs the server decision D5), PERF-02 (the map still loads every place; the answer is compressed), TEST-01 (more journeys: messages, reviews, the phone-code step), OPS-01, OPS-04, LEGAL-01 (outside accounts and your review), and the open items PROD-01, PROD-02, PROD-03, CODE-01, I18N-01, SEC-03.

Simulated users (2026-12-20, `docs/audits/USERS-2026-12-20.md`): eight AI-played people found where the app is hard to use. Fixed first, the three that stopped or misled the most:

- **UX-RAMI-01 / UX-CLAIRE-01** the Reserve bar sits above the bottom tabs of a signed-in guest on a phone (and the page has room for both), so the button can be pressed; tested by clicking it on the phone layout.
- **UX-UMKHALED-01** a phone number is turned into +963 only when it is a Syrian mobile (09 and 8 digits); `0176…` is no longer rewritten (the WhatsApp button is hidden rather than sent to a stranger), and a booking for someone else with such a number asks for the country code (`phone_country_needed`); the "their phone" fields say so. One rule on the server (`international_digits`) and in the browser (`phone.js`), with the same table of cases tested in both.
- **UX-ANNA-02** "Paid now" is "To pay now (10% of each)" and the cash part is shown ("The rest, in cash to each host or driver") on the trip review and the quick plan.
- The rest of the list (host "what is missing" list, admin warnings, driver wording, keyboard focus, lost-answer message, names in greetings, a support contact...) is open: see section 3 of that report.

Closed question: the filter panel does close with Escape.

Bug hunt 2026-12-21 (after the Map tab): no High bugs; three Medium and six Low, all fixed:

- **MED-1** a wallet transfer number typed in Arabic or Persian digits was a different number from the same one in 0-9, so the "one number, one person" rule (MON-07) could be bypassed, and `²` was accepted as a number. `booking_rules.clean_number` turns them into 0-9 and refuses anything else, for stays, services and the re-sent number.
- **MED-2** deleting an account left the reviews the person wrote (free text). They are now deleted and the home's rating is worked out again.
- **MED-3** the laptop server for phones (`tools/lan_server.py`) gave anyone on the Wi-Fi the admin account with the published demo password. The admin now gets its own random password on first start (printed in the window, kept in `~/bnb-lan-data/admin-password.txt`); guest and host keep `demo12345`.
- Low: ending a session accepted `%` as a wildcard (exact id now); a backend test could fail because the server's startup cleanup raced it; the "Browse on the map instead" link flashed for signed-in people while the app checked who they were; on wide screens the guest tabs vanished on the map page (a thin tab row now); the tab bar was named "Family trips" for screen readers ("Main menu" in four languages); the admin search treated `%` and `_` as wildcards; the laptop server's `.env` reader ignored `export` and an empty variable hid the file's value.

Simulated-user findings fixed (2026-12-21, second round; the list in `USERS-2026-12-20.md`):

- **Names in greetings** keep "Um" / "Abu" / "Abd" with the name after them (`frontend/src/names.js`, tested).
- **Lost answer:** a booking whose answer did not arrive says "we may have received it: check Your trips before sending again" (`lost_answer`), not a plain error.
- **Keyboard and low vision:** a "Skip to the content" button, focus goes to the page after moving to another page, a ring on the search boxes that hid their own, each "Cancel booking" is named by its trip, focus moves into the confirmation and back, Escape closes it.
- **Admin:** the overview counts ID checks waiting (`verifications_waiting`); Suspend, Reject payment and Confirm payment say what will happen and ask once more; a grey button says why; a rate more than 50% away from the current one asks "check for a typo".
- **Hosts:** the review screen lists the phone and the tick that publishing needs, with links; a host with no homes (a driver, a guide) gets "Your services" instead of "Your homes"; a ride request on Today shows its time, route and flight.
- **Guests:** each active trip card shows the 10% now / the rest in cash, and whether cancelling is still free; a heart pressed while signed out says why, and brings the person back after signing in.
- Still open from that list: a WhatsApp message after tick approval (OPS-01), a support contact (decision D2), typed text kept when a page reloads, safety information on "First time in Syria" and the finished legal pages (your content and the lawyer), the event in the trip builder, euros until an admin sets a rate, status words that differ between My trips and Family trips, price boxes for drivers (currency and unit).

Bug hunt 2026-12-22 (five hunters in parallel, reports `docs/audits/BUGS-2026-12-22-BE3|BE4|BE5|FE3|FE4.md`, proof scripts in `docs/audits/repro/`): 5 High, 33 Medium, 49 Low found; fixed in the same night, each with a test (`backend/tests/test_hunt_2026_12_22.py`, `frontend/src/*.test.js`, `frontend/e2e/second-round.spec.js`):

- **High:** a 100-megapixel picture of 31 KB was decoded in full (840 MB, the server frozen): refused by its header, decoded off the event loop (BE3-01). Event seats could be sold twice: one lock around the seat check and the save (BE5-01). The 5-tries limit on reset and phone codes was beaten by parallel guesses: a try is taken in one atomic step before the check, and limits per address (BE4-02). The first assistant message held the database write lock while the AI thought (BE4-01). "See all" and "See places nearby" on every place page led to "Page not found" (FE4-01).
- **Medium, money and bookings:** the host's 48 hours start when the admin checks the payment (BE5-02/BE3-02, new column `payment_checked_at`); the same request sent twice at once is one booking (BE3-03); a corrected transfer number replaces the old one (BE3-04/BE5-09); an accept cannot undo a cancel (BE5-08/BE3-13); a free event needs no payment proof (BE5-06); a retry after the host accepted returns the booking (BE3-20); car, ride, tour and ticket requests, their answers and every cancellation now send alerts (BE5-03); the admin payment filter for services runs before the row limit (BE5-04).
- **Medium, trust and privacy:** a tick given for one address no longer follows a home that is hidden, moved and published again, and a translation of the area is not a new address (BE3-06/07); ID photos are deleted 30 days after the last decision or upload for every host who is not waiting, and a renewal's new photos are kept (BE4-09/10); rejecting a new kind of offer keeps the tick on the old one (BE4-12); deleting an account also removes the notes of ride and tour bookings (BE4-11); mail goes over a checked TLS connection (BE4-03); queued messages are sent once and a failing channel does not block the others (BE4-04/05); limits per account and address for codes and reports (BE4-07/15); the hourly failed-login limit really counts an hour (BE4-08).
- **Medium, screens:** verification reasons have text in four languages (FE3-02); Arabic-keyboard digits in codes and transfer numbers (FE3-03); the call time is shown in Damascus time (FE3-04); the ID and proof upload buttons work with the keyboard (FE3-05); each account-page form shows its own error (FE3-06); a failed start-up request no longer looks like "signed out" and a cut-off booking answer says "we may have received it" (FE4-05/06); a free child ticket no longer makes an event "Free" (FE4-03); the hosting bar learns about a first home (FE4-04); the demo follows the server's search text and limits (FE4-02/07/15).
- **Low:** day visits are one day on the host's Today and in Family trips (FE3-01); Syria's date everywhere in the browser (FE3-12/FE4-10); the free search no longer reads "7 nights" as 7 guests (BE3-05); "Hosted by Um Khaled" (BE3-08); lone surrogates, a NUL byte in an address, huge numbers in addresses, HEAD requests, and an unknown POST (BE3-09/10/18, BE4-21); a refused request no longer uses up the address's limit (BE3-11); and the rest of the reports' Low items, listed there with their fixes.
- Still open from the reports: BE4-S items and the suspected items of each report (S1..S5 of FE3, S1..S3 of FE4, BE5-S1..S3), none proven.

Second app-tester run 2026-12-22 (`docs/audits/TEST-2026-12-22.md`): 108 new end-to-end tests per project (suite now 563 passed, 11 skipped by design on desktop and phone), 9 new bugs, all fixed the same night: **E2E-16** the footer links were under the bottom tab bar on phones (the room is now on the footer too); **E2E-17** a free ticket no longer talks about a 10% fee; **E2E-18/19** every "Sign in" link (Your trips, Saved, Messages, Account, hosting pages, admin, the menu) and "Change" on the sign-up form keep the page (`signInLink.js`); **E2E-20** ride, guide and ticket boxes and the new car, driver, guide and event forms keep typed text through a reload; **E2E-21** long emails wrap in the admin lists; **E2E-22** text for a driver, guide or event that no longer exists; **E2E-23** city names and decision words (not raw keys) on the admin screens; **E2E-24** the account menu opens above the Reserve bar. Still open there: the message box, reviews and reports do not keep typed text yet.

Follow-up 2026-12-22 (after the morning check): **CI flakiness found and fixed.** Two older queue tests failed now and then on GitHub only. Cause: after a booking with a real provider, alerts are handed over by short background threads; a thread left over from an earlier test could run during the next test and mark that test's queued message as sent. The test client now waits for those threads at the end of every test (`trust._senders`, `tests/conftest.py`). Also fixed from the suspected items: an empty Gemini turn is no longer saved (BE4-S1); a checklist with more ticks than needed is accepted (BE4-S9); Syria's date for the tick removal (BE4-S6); chat messages are limited (BE4-S7); queued alerts of a deleted account are dropped (BE4-S8); alerts are saved in the same transaction as the booking (BE4-S5); one 60-second memory of AI failures (BE3-S3); typed text kept in the message box, reviews, replies and reports (E2E-20, completed); "could not load reviews" instead of "no reviews yet" (FE4-08); the request lists keep a busy marker per card (FE3-S1); the admin booking search waits 300 ms (FE3-S2); the map pins are redrawn when the language changes (FE4-S1); late answers cannot overwrite newer contacts (FE4-S2); the service worker drops the built files of old deploys (FE4-09, with tests `src/sw.test.js`); the guest tab bar is not shown on the admin's own page.
