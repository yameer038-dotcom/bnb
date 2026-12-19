---
name: bughunt
description: Hunt for bugs and programming mistakes in all the SYRIAbnb code. Runs the linters and four bug-hunter agents in parallel (backend core, backend services and AI, frontend pages, frontend components), each reading its part line by line and proving bugs with reproductions, then merges one fix list. Use when the user types /bughunt or asks to check all the code for bugs before fixing the app.
---

Check all the code for bugs.

1. Run `python tools/code_check.py` (Python with the backend packages) and note the totals.
2. Start four `bug-hunter` agents at the same time (Agent tool, `subagent_type: "bug-hunter"`, in the background), one per scope.
   Give each the folder, its tag and its files, and the report name `docs/audits/BUGS-<date>-<TAG>.md`:
   - **BE1** backend core: `backend/app/*.py` (not the `demo_*`, `load_*` files) and `backend/app/features/` except `services/`,
     `verification.py`, `assistant.py`, `trip_builder.py`, `notify.py`; with their tests.
   - **BE2** backend services, trust and AI: `backend/app/features/services/`, `verification.py`, `assistant.py`,
     `trip_builder.py`, `notify.py`, `backend/app/ai_search.py`, `ai_json.py`, `gemini.py`; with their tests.
   - **FE1** frontend pages: `frontend/src/pages/`.
   - **FE2** frontend components and core: `frontend/src/components/`, `App.jsx`, `api.js`, `servicesApi.js`, `talkApi.js`,
     `trustApi.js`, `price.js`, `stayDates.js`, `tripSchedule.js`, `trustFormat.js`, `search.js`, `auth.js`, `demo.js`,
     `theme.js`, `dataSaver.js`, and the frontend tests.
3. When all four finish, write `docs/audits/BUGS-<date>.md`: one merged list ordered by severity with the fix order, and counts.
   Do not fix anything yourself unless the user says to.
4. Tell the user the totals, the top bugs and where the reports are, and ask which to fix first.
