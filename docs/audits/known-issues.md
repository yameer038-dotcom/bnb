# Known issues

The running list. The app-auditor reads this first, so it does not report the same thing twice.
Status: `open`, `fixed`, `accepted` (we chose to live with it), `decision` (the owner has to choose first).
Details and fixes: `AUDIT-2026-12-19.md` (first, quick audit) and `AUDIT-2026-12-19-2.md` (full audit, commit f4fe567).
"Last seen" is the last audit that confirmed the item is still there.

| ID | Title | Severity | Status | First seen | Last seen |
|---|---|---|---|---|---|
| OPS-01 | Nothing can send codes or messages (log only) | Critical | decision (D4) | 2026-12-19 | 2026-12-19 (2) |
| OPS-02 | Demo data and a known-password script can reach production | High | open | 2026-12-19 | 2026-12-19 (2) |
| OPS-03 | A failed alert turns a saved booking into an error 500 | High | open | 2026-12-19 (2) | 2026-12-19 (2) |
| OPS-04 | Docker image cannot write photo folders; they are outside the /data volume | High | open | 2026-12-19 (2) | 2026-12-19 (2) |
| SEC-04 | Trip-builder reader: no sign-in, no limit, paid AI | High | open | 2026-12-19 (2) | 2026-12-19 (2) |
| MON-03 | No maximum stay length: one request can pin the server | High | open | 2026-12-19 (2) | 2026-12-19 (2) |
| PRIV-04 | .dockerignore does not exclude backend/private (ID photos) | High | open | 2026-12-19 (2) | 2026-12-19 (2) |
| PROD-04 | Guests can book without an account and are then stuck | High | decision (D8) | 2026-12-19 (2) | 2026-12-19 (2) |
| LEGAL-01 | No privacy policy or terms | High | decision (D7) | 2026-12-19 | 2026-12-19 (2) |
| PRIV-01 | ID photo deletion runs only when an admin opens the queue (also: old sessions, codes, login failures never deleted) | High | open | 2026-12-19 | 2026-12-19 (2) |
| MON-01 | Three different cancellation rules shown or applied | High | decision (D1) | 2026-12-19 | 2026-12-19 (2) |
| PERF-01 | One 950 KB script file (273 KB gzip) | High | open | 2026-12-19 | 2026-12-19 (2) |
| MON-02 | Unanswered ticket requests hold seats forever | Medium | open | 2026-12-19 | 2026-12-19 (2) |
| MON-04 | Pending requests never close; hosts can accept past dates | Medium | open | 2026-12-19 (2) | 2026-12-19 (2) |
| MON-05 | A retry after a lost answer makes a duplicate booking | Medium | open | 2026-12-19 (2) | 2026-12-19 (2) |
| MON-06 | A host can book and review their own listing | Medium | open | 2026-12-19 (2) | 2026-12-19 (2) |
| MON-07 | Same wallet transaction number reusable on any bookings | Medium | open | 2026-12-19 (2) | 2026-12-19 (2) |
| UX-01 | A rejected payment is a dead end and looks like "waiting" | Medium | open | 2026-12-19 (2) | 2026-12-19 (2) |
| UX-02 | Family trips shows "no trips" when the server fails | Medium | open | 2026-12-19 (2) | 2026-12-19 (2) |
| UX-03 | Multi-day car rentals vanish from Family trips on day one | Medium | open | 2026-12-19 (2) | 2026-12-19 (2) |
| TRUST-02 | A host whose tick was removed has no way back | Medium | open | 2026-12-19 (2) | 2026-12-19 (2) |
| TRUST-01 | Expired or reset tick leaves listings live | Medium | decision (D3) | 2026-12-19 | 2026-12-19 (2) |
| PROD-05 | Admins cannot hide a car, driver, guide or event; reports only for homes | Medium | open | 2026-12-19 (2) | 2026-12-19 (2) |
| SEC-05 | Anyone can lock a person out of their account (login limit by email only) | Medium | open | 2026-12-19 (2) | 2026-12-19 (2) |
| SEC-06 | No limits on sign-up, anonymous booking, call-slot hoarding | Medium | open | 2026-12-19 (2) | 2026-12-19 (2) |
| PRIV-05 | Uploaded place photos keep GPS data | Medium | open | 2026-12-19 (2) | 2026-12-19 (2) |
| LEGAL-02 | No account deletion, data export or password change | Medium | open | 2026-12-19 (2) | 2026-12-19 (2) |
| PERF-05 | Google Fonts stylesheet blocks first paint (and privacy) | Medium | open | 2026-12-19 (2) | 2026-12-19 (2) |
| PERF-06 | Host photos served at original size | Medium | open | 2026-12-19 (2) | 2026-12-19 (2) |
| OPS-05 | Assistant has no circuit breaker when the AI is slow or down | Medium | open | 2026-12-19 (2) | 2026-12-19 (2) |
| PRIV-02 | Relatives' names and phones stay in the browser | Medium | open | 2026-12-19 | 2026-12-19 (2) |
| PRIV-03 | Assistant chats are never deleted | Medium | open | 2026-12-19 | 2026-12-19 (2) |
| SEC-01 | AI limits are one shared in-memory counter | Medium | open | 2026-12-19 | 2026-12-19 (2) |
| SEC-02 | No security headers; Secure cookies only if set | Medium | open | 2026-12-19 | 2026-12-19 (2) |
| PERF-02 | Whole places list in one uncompressed response | Medium | open | 2026-12-19 | 2026-12-19 (2) |
| DATA-01 | No database migrations; SQLite | Medium | decision (D5) | 2026-12-19 | 2026-12-19 (2) |
| I18N-01 | French and German not reviewed by a native speaker | Medium | open | 2026-12-19 | 2026-12-19 (2) |
| TEST-01 | No tests of screens or journeys | Medium | open | 2026-12-19 | 2026-12-19 (2) |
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

## Decisions waiting

- **D1** How the 10% fee is refunded and which cancellation rule applies.
- **D2** The support WhatsApp number (`SUPPORT_WHATSAPP` in `backend/.env`).
- **D3** What happens to listings when a tick expires or is reset.
- **D4** How codes and alerts are sent (WhatsApp Business, SMS, email). Fix OPS-03 first.
- **D5** Where the real server and database live, and who backs them up.
- **D6** Whether event organizers need the tick.
- **D7** Who writes and approves the privacy policy and terms.
- **D8** May a guest book without an account? (recommended: sign in inside the booking page, with a confirmed phone)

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

Closed question: the filter panel does close with Escape.
