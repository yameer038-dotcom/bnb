# App audits

An AI reviewer for the whole app. It finds gaps, proves them, and writes a list of issues with how to fix each.

## How to run it

| Way | What you get | Time |
|---|---|---|
| Type `/audit` in Claude Code (optionally `/audit security`, `/audit performance`, `/audit ux`) | The full review by the `app-auditor` agent: scan, tests, build, every area, the user journeys, product gaps. Writes `AUDIT-<date>.md` and updates `known-issues.md`. | 15 to 30 minutes |
| Ask: "use the app-auditor agent" | The same | same |
| `python tools/audit_scan.py` | Only the mechanical checks: open endpoints, N+1 queries, accessibility hints, untranslated text, secrets, big bundles. No AI. | 4 seconds |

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
