# Medical trips: wording to change when a real clinic is added

Every place that calls the clinics or prices demo or made-up, or says the request is not sent to a clinic.
Line numbers are as of 2026-12-25; search for the key or the quoted words if a file has moved on.

Before editing:

- A real clinic does not make stays, rides, payments or the rest of the site real. Keep "nothing is booked or
  charged" wherever it is still true.
- Keep "this is not medical advice" and "the clinic confirms your treatment". Remove only the demo part.
- "The app does not send the request to the clinic" is about behaviour. Change it only if the app starts
  sending it, or to say that SYRIAbnb staff pass it on (and get the patient's consent first, see
  `medical-trips-launch.md`).

## 1. What users see (ar, en, fr, de)

### `frontend/src/i18n/features/medical.js`

| Key | Shown | en | ar | fr | de | Says |
|---|---|---|---|---|---|---|
| `med.disclaimer` | top of `#/medical` | 13 | 101 | 189 | 277 | clinics, prices and durations are made-up examples |
| `med.requestNote` | by the Send button | 61 | 149 | 237 | 325 | "This is a demo" |

### `frontend/src/i18n/features/medical-assistant.js`

| Key | Shown | en | ar | fr | de | Says |
|---|---|---|---|---|---|---|
| `medAsk.notAdvice` | the assistant's trip card | 8 | 18 | 28 | 38 | demo, made-up clinic and price |

### `frontend/src/i18n/features/legal.js`

| Key | en | ar | fr | de | Says |
|---|---|---|---|---|---|
| `legal.terms`, section "Medical trips" / "الرحلات العلاجية" / "Voyages médicaux" / "Medizinreisen", first paragraph | 59 | 126 | 193 | 260 | "clinics, prices and durations shown today are made-up examples" |
| `legal.privacy`, section "Who sees it", medical trip paragraph | 35 | 102 | 169 | 236 | "The app does not itself send it to the clinic, a host or a driver" |

If either legal text changes in a way that matters, also raise `LEGAL_VERSION` in
`frontend/src/legalVersion.js` (line 3) and `TERMS_VERSION` in `backend/app/legal.py`. A test checks that they agree.

### Site-wide demo wording (not medical only)

These also appear around the medical pages. Change them only when the whole site stops being a demo.

| File | Key | Line in each | Says |
|---|---|---|---|
| `frontend/src/i18n/en.js`, `ar.js`, `fr.js`, `de.js` | `disclaimer` (page footer, `App.jsx` 308) | 5 | demo; places and prices are examples; no money is taken |
| the same four files | `demo` (header tag, `App.jsx` 284) | 3 | "Demo" |

`frontend/src/i18n/bundles/*.js` and `frontend/dist/` are generated: do not edit them, rebuild.

## 2. The assistant's instructions

| File | Line | Text |
|---|---|---|
| `backend/app/features/assistant.py` | 660 | "The clinics listed are demo examples." (one English prompt for all languages; keep the rest of the line) |

## 3. Demo data

`backend/app/features/medical_trips.py`:

| Lines | What | Languages |
|---|---|---|
| 4-5 | module docstring: clinics and prices are made-up until real ones are added | English |
| 85-103 (`_DEMO`) | five clinic names with "Demo" / "التجريبي" / "(démo)" / "Demo-", and their made-up prices and nights | en, ar, fr, de |
| 107, 110-111 (`_demo_clinics`) | `about`: "A made-up clinic for trying the trip builder." / "عيادة وهمية لتجربة مخطط الرحلة." | en, ar, fr, de |

Editing this code does not change an existing database. The rows `clinic-demo-1` to `clinic-demo-5` are created
only outside production, when the table is first made. On a live database, hide them in `#/medical-admin`,
Clinics tab (`docs/deploy.md` 121-126). The `about` text is shown to users under the clinic picker
(`MedicalTrip.jsx` 410).

## 4. Documents

| File | Lines | Language | Says |
|---|---|---|---|
| `README.md` | 24 | en | clinics, prices and durations are made-up examples |
| `docs/deploy.md` | 121-127 | en | hide the demo clinics, then change the wording (keep until done) |
| `docs/medical-trips.md` | 9-10 | en | made-up demo examples, never real clinic names, not created in production |
| `docs/medical-trips-faq.md` | 15 | ar | clinics, prices and durations in the demo are not real |
| `docs/medical-trips-faq.md` | 73 | en | the same |
| `docs/medical-trips-copy.md` | 1, 3-4, 11, 40 | en | draft for a demo; made-up examples; no money |
| `docs/medical-trips-copy.md` | 72, 102 | ar | draft for a demo only |
| `docs/medical-trips-launch.md` | 14, 26-28, 109 | en | the app is a demo; texts call clinics examples and say the request is not sent |
| `docs/medical-coordinator-guide.md` | 71 | en | the "demo" clinics are made-up; do not show a real one before the checks |
| `docs/medical-coordinator-guide.ar.md` | 71 | ar | the same |

The FAQ and copy documents have no French or German version. The FAQ also has unfilled placeholders about what
is passed to the clinic (lines 58 and 116); fill them at the same time.

## 5. Tests that use the demo clinics

No test was found that checks the disclaimer sentences. These depend on the demo rows or names and must keep
their demo data, or be updated if `_DEMO` changes:

- `frontend/e2e/medical-trips.spec.js` (`clinic-demo-1`, `clinic-demo-4`; line 204 expects "مركز الأسنان التجريبي")
- `frontend/e2e/medical-trips-more.spec.js` (`clinic-demo-1` to `-4`; French and German demo names at lines 36 and 44)
- `backend/tests/test_medical_trips.py`, `backend/tests/test_medical_assistant.py`
- `docs/audits/repro/_medical.py` and `medical-*.py` (`clinic-demo-1`)
