---
name: audit
description: Run the SYRIAbnb app auditor. It reviews the whole app for bugs, gaps, security and privacy problems, slow spots, accessibility and translation problems and missing product pieces, and writes a prioritised list with how to fix each into docs/audits. Use when the user types /audit or asks for a full app review, a health check, or "what is missing in the app".
---

Run a full review of the app with the `app-auditor` agent.

1. Tell the user in one line that the audit takes a while (about 15 to 30 minutes) and that the laptop must stay on.
2. Start the `app-auditor` agent (Agent tool, `subagent_type: "app-auditor"`). Pass it:
   - the folder to audit (the current project; if it has no `tools/audit_scan.py`, the sibling `bnb-ai`),
   - the area to go deep on if the user typed one after `/audit` (security, privacy, money, performance,
     accessibility, translations, ux, product); otherwise "everything".
3. When it finishes, give the user its short summary and the path of the report (`docs/audits/AUDIT-<date>.md`).
4. Do not fix anything yourself. Ask which findings to turn into tickets or to build first.

To run only the quick mechanical scan (4 seconds, no AI): `python tools/audit_scan.py`.
