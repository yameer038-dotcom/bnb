# The medical side: what is built, and what needs new backend work

A traveller picks Travel or Medical tours after signing in, and the first time the app is opened (`#/welcome`). The pick is kept in
the browser until sign-out (`frontend/src/platform.js`).

| Address | Page |
|---|---|
| `#/medical` | Home: specialties, how it works, clinics |
| `#/medical/specialty/:key` | Treatments and clinics of one specialty (`frontend/src/specialties.js`) |
| `#/medical/clinic/:id` | A clinic: treatments, dates, stays near it, rides from the airport and from the stay, one total |
| `#/medical/plan` | The trip builder. Old links to `#/medical?...` still open it |
| `#/medical/trips` | My medical trips, with reports |

It all uses what existed: `GET /api/medical/procedures`, `/clinics` and `/plan`, the stay search and the drivers. Travel shows nothing
medical; its assistant answers a medical question with a button to the medical side (`side: "travel"` on `POST /api/assistant`).

## Not built: needs a decision and new backend work

### Skin care
Shown as "Coming soon", because no skin treatment exists.
1. Choose the treatments with a clinic (for example acne care, laser, peeling).
2. Add each to `PROCEDURES` in `backend/app/features/medical_trips.py`, with its name in four languages.
3. Add their keys to `skin` in `frontend/src/specialties.js`, and their words to the assistant's `SERVICE_WORDS`.
4. Give them to a clinic (admin page) with price, nights and visit days. Add tests.

### Doctor profiles
Patients cannot see doctors. The doctors in the database are accounts that read reports; they are private and must not become public
profiles by themselves.
1. A new table for public profiles: clinic, name, specialty, languages, years of experience, photo, short text in four languages,
   status (draft or live). Separate from the report-reading accounts.
2. Admin: add, edit and hide a profile. Record who checked the licence and when; a profile is not live without it.
3. Public API: the doctors of a clinic and of a specialty, live ones only.
4. Pages: doctors on the clinic and specialty pages, and a page per doctor. Choosing a doctor in a request is a later step.
5. Privacy and terms: say what is shown about doctors, and get each doctor's written consent.

### Smaller gaps
- Distances use an approximate point made from the clinic's city and area. Exact ones need a map point per clinic.
- "All stays in ..." searches the clinic's city, not its district. Few places have the same district as a clinic.
- The assistant's clinic search still works in the API but no page uses it: Travel no longer shows it, and the medical side has no
  assistant yet.
- The view-only public demo has no medical data, so the medical side only shows a note there.

## The search box and the medical agents

- `#/welcome` has one search box. `frontend/src/homeSearch.js` decides in the browser, by plain rules, which side the words open; what is
  typed is not sent anywhere until a result is picked.
- `#/medical/agents` asks `POST /api/medical/agents/plan` (`backend/app/features/medical_agents.py`), a stream of events: planner, clinic, stay,
  rides, budget. The trip and its prices come from `medical_trips.plan()`; the reasons are codes with facts (the only clinic, the lowest
  price, the closest free stay). A model may only read the words, and only into treatments of our list. A complaint gives no treatment.
- `#/medical/trip` shows the trip with one total. Every part can be changed; it is sent with the button only.
- `treatment_words.json` is in `backend/app` and in `frontend/src` (as `treatmentWords.json`); a test holds the two together.
