---
name: usertest
description: Run simulated users through the whole SYRIAbnb app and report where real people would find it hard: a grandmother abroad booking for family, a student on a slow phone, a first-time host, a tourist, a driver, an admin, a keyboard-only user. Use when the user types /usertest or asks for fake users, user testing or "where is it hard for people".
---

# /usertest

1. Build the frontend once (`cd frontend && npm run build`): the personas share `frontend/dist` and must not rebuild it.
2. Launch the `user-simulator` agents in the background, in parallel, each with two or three personas, its own
   `TEST_PORT` (8031, 8032, ...) and `PERSONA_OUT` folder, the backend Python path, today's date, and the
   reminder that it must not edit app code, build, commit, push or install anything.
3. When they all finish: check that only `frontend/personas*`, `docs/audits/USERS-*` changed (`git status --short`);
   read every report; check two or three claims yourself (screenshot or API); then write one merged report
   `docs/audits/USERS-<date>.md`: the friction map (what hurts most people, ranked), per persona a short story, and the
   questions only real users can answer. Say clearly that the people are simulated.
4. Tell the user the top friction points in plain words and offer to fix them; never commit or push without a request.
