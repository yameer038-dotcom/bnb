# App audits

An AI reviewer for the whole app. It finds gaps, proves them, and writes a list of issues with how to fix each.

## How to run it

| Way | What you get | Time |
|---|---|---|
| Type `/audit` in Claude Code (optionally `/audit security`, `/audit performance`, `/audit ux`) | The full review by the `app-auditor` agent: scan, tests, build, every area, the user journeys, product gaps. Writes `AUDIT-<date>.md` and updates `known-issues.md`. | 15 to 30 minutes |
| Ask: "use the app-auditor agent" | The same | same |
| `/bughunt` | The code review: the linters plus four `bug-hunter` agents reading every file of the app line by line, proving each bug with a small reproduction (saved in `repro/`), then one merged fix list (`BUGS-<date>.md`). | 15 to 30 minutes |
| `python tools/code_check.py` | The linters only: Ruff (Python), ESLint (React hooks and mistakes), missing translation keys, server error codes nobody can read. | 6 seconds |
| `python tools/audit_scan.py` | Only the mechanical checks: open endpoints, N+1 queries, accessibility hints, untranslated text, secrets, big bundles. No AI. | 4 seconds |

## Two agents, two jobs

- **app-auditor** looks at the product: gaps, security and privacy posture, money rules, speed, accessibility, missing features.
- **bug-hunter** looks at the code: logic mistakes, crashes, races, wrong dates and money maths, React hook errors, weak tests.

## What is here

- `AUDIT-<date>.md`: the reports, newest last. Each finding has an ID, severity, where, what is wrong, evidence, how to fix, effort.
- `known-issues.md`: the running list with each issue's status (`open`, `fixed`, `accepted`, `decision`). The agent reads it first so it does not report the same thing twice.
- `scan-latest.json`: the scanner's details (not kept in git).

## How to use a report

1. Read "Do these first" and "Needs the owner's decision".
2. Decide the questions; the agent cannot.
3. Turn findings into tickets with the "Ticket list" at the end (one line each).
4. After fixing, run `/audit` again: fixed items move to `fixed`.

## What it never does

It never edits the app, commits, pushes, installs anything, calls paid AI, sends messages, or reads secrets and ID photos.
It audits the folder it starts in (the newest code is in `bnb-ai`, branch `integration/platform`).

## The app tester (`/apptest`)

`.claude/agents/app-tester.md` tests the app as guests, hosts and admins do, in a real browser (Playwright), in
Arabic and English, on desktop and a phone screen. It only ever uses `tools/test_server.py` (a throw-away database,
the demo accounts, no AI, messages to the log). It runs `frontend/e2e/`, explores what is not covered, adds tests
there, and writes `docs/audits/TEST-<date>.md` with every failure (IDs `E2E-NN`). It never edits app code.

Run the suite yourself: `cd frontend && BNB_PYTHON=<backend python> npm run e2e` (about one minute).

