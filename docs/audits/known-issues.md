# Known issues

The running list. The app-auditor reads this first, so it does not report the same thing twice.
Status: `open`, `fixed`, `accepted` (we chose to live with it), `decision` (the owner has to choose first).
Details and fixes: the newest `AUDIT-*.md`.

| ID | Title | Severity | Status | First seen |
|---|---|---|---|---|
| OPS-01 | Nothing can send codes or messages (log only) | Critical | decision (D4) | 2026-12-19 |
| OPS-02 | Demo data and a known-password script can reach production | High | open | 2026-12-19 |
| LEGAL-01 | No privacy policy or terms | High | decision (D7) | 2026-12-19 |
| PRIV-01 | ID photo deletion runs only when an admin opens the queue | High | open | 2026-12-19 |
| MON-01 | Three different cancellation rules shown or applied | High | decision (D1) | 2026-12-19 |
| PERF-01 | One 927 KB script file | High | open | 2026-12-19 |
| MON-02 | Unanswered ticket requests hold seats forever | Medium | open | 2026-12-19 |
| PRIV-02 | Relatives' names and phones stay in the browser | Medium | open | 2026-12-19 |
| PRIV-03 | Assistant chats are never deleted | Medium | open | 2026-12-19 |
| SEC-01 | AI limits are one shared in-memory counter | Medium | open | 2026-12-19 |
| SEC-02 | No security headers; Secure cookies only if set | Medium | open | 2026-12-19 |
| PERF-02 | Whole places list in one uncompressed response | Medium | open | 2026-12-19 |
| DATA-01 | No database migrations; SQLite | Medium | decision (D5) | 2026-12-19 |
| TRUST-01 | Expired or reset tick leaves listings live | Medium | decision (D3) | 2026-12-19 |
| I18N-01 | French and German not reviewed by a native speaker | Medium | open | 2026-12-19 |
| TEST-01 | No tests of screens or journeys | Medium | open | 2026-12-19 |
| PROD-01 | Shared links show no preview | Medium | open | 2026-12-19 |
| PROD-02 | Only stays can be reviewed | Medium | open | 2026-12-19 |
| SEC-03 | ID photos unencrypted at rest | Low | open (suspected) | 2026-12-19 |
| PERF-03 | Extra queries per host when building lists | Low | open | 2026-12-19 |
| PERF-04 | 22 list endpoints with no limit | Low | open | 2026-12-19 |
| DEP-01 | Packages not pinned; no security audit in CI | Low | open | 2026-12-19 |
| CODE-01 | Long files; "for someone else" written four times | Low | open | 2026-12-19 |
| PROD-03 | No calendar (iCal) sync | Low | open | 2026-12-19 |

## Decisions waiting

- **D1** How the 10% fee is refunded and which cancellation rule applies.
- **D2** The support WhatsApp number (`SUPPORT_WHATSAPP` in `backend/.env`).
- **D3** What happens to listings when a tick expires or is reset.
- **D4** How codes and alerts are sent (WhatsApp Business, SMS, email).
- **D5** Where the real server and database live, and who backs them up.
- **D6** Whether event organizers need the tick.
- **D7** Who writes and approves the privacy policy and terms.

## Accepted

- Payments are simulated (decided: stays simulated until the owner says otherwise).
- Event organizers do not need the tick yet (the trust plan covers homes, cars, drivers and guides).
- The Gemini key was pasted in a chat once: it must be replaced with a new one (owner's action, not a code fix).
- The Gemini free plan allows about 15 calls a minute: a paid plan is needed for real traffic.
