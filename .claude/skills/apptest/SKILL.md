---
name: apptest
description: Test the whole SYRIAbnb app like real users, in a real browser, in guest mode, host mode and admin mode (Arabic and English, desktop and phone). Runs the end-to-end suite, explores what it does not cover, adds tests and writes a report of every failure. Use when the user types /apptest or asks to test the app, guest mode or host mode.
---

# /apptest

Optional argument: `guest`, `host`, `admin` or `all` (default `all`): which part of the coverage list to explore
after the full suite has run.

1. Check the setup in one command from the repo root (`bnb-ai`): Playwright is installed
   (`cd frontend && npx playwright --version`) and the backend Python exists
   (`../bnb/backend/.venv/Scripts/python.exe`, or `backend/.venv/Scripts/python.exe`). If Playwright or its
   Chromium is missing, tell the user and stop: do not install anything without asking.
2. Tell the user the agent is starting, that it takes about 20 to 60 minutes and that the computer must stay on.
3. Launch the `app-tester` agent in the background. In its prompt give: the repo folder, today's date for the
   report name, the part to explore (the argument), the absolute path of the backend Python for `BNB_PYTHON`,
   and the reminder that it must not edit app code, commit, push or install packages.
4. When it finishes:
   - check that it changed only `frontend/e2e/` and `docs/audits/` (`git status --short`);
   - re-run the suite once yourself (`cd frontend && BNB_PYTHON=... npm run e2e`) to confirm its numbers;
   - check two or three of its bug claims yourself (open the screenshot or call the API);
   - add the new bugs to `docs/audits/known-issues.md` with their E2E IDs (status `open`);
   - tell the user: tests run and passed, new tests, bugs by severity and the top ones, the report path;
   - ask before committing; never push without the user's request.
