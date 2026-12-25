# SYRIAbnb (demo)

A demo of booking houses, chalets and farms in Syria, in Arabic, English, French and German.
FastAPI backend and React (Vite) frontend.

Listings are examples and no money is taken.

## Features
- Search by city or type, in any of the four languages
- Colors and landmark art change with the city or type
- Place details and booking with a 10% fee, the rest paid in cash on arrival
- ShamCash, Syriatel Cash, MTN Cash and Visa / Mastercard options (simulated)
- Feedback shared by WhatsApp or copied
- Places and booking requests kept in a database
- Accounts for guests and hosts, with sign-in kept in a secure cookie
- Hosts add, edit, publish and delete their own listings, in any of the four languages
- Hosts accept or decline booking requests; guests follow theirs under "Your trips"
- Dates of an accepted stay can no longer be booked or accepted again
- Hosts upload up to 10 photos per place (JPEG, PNG or WebP, 5 MB each); the first is the cover
- Medical trips: pick a treatment and a clinic and see the whole trip with one total (below)

## Medical trips
A trip builder at `#/medical`, also reached from the Services page. The contract is in
`docs/medical-trips.md`. The clinics, prices and durations it starts with are made-up examples,
patients may add medical reports for the clinic’s doctor (docs/medical-reports.md), and nothing is booked or charged.

- Pick a treatment (dental implants, veneers and crowns, teeth cleaning and whitening, LASIK,
  hair transplant or a health check-up), a clinic, the arrival date, the number of people and,
  if you want airport rides, the airport.
- The plan shows a day-by-day schedule (no visits on Fridays), up to three places near the clinic
  that are free on those dates, up to three drivers for each ride (to and from the airport, and to
  and from the clinic on each visit day) and one total. Any stay or ride can be changed or skipped.
  "Pay now" is 10% of the stay and rides; the treatment is not included in it.
- A signed-in guest sends the plan with a phone number, then follows or cancels it under
  "My medical trips" on the same page. Sending it, or an admin confirming it, does **not** book the
  stay or the rides: the guest sends each of those requests from the links shown.
- The assistant can also find clinics and price a trip, with a link that opens it in the builder.

Admins use `#/medical-admin` (also linked from the admin page): they confirm or decline waiting
requests, and add, edit, hide or show clinics. Admins are alerted to a new or cancelled request and the guest to the answer; with `NOTIFY_BACKEND=log` (the default) alerts are only written to the server log, so check the page.

## Backend
```
cd backend
python -m venv .venv
.venv\Scripts\activate      # Windows (source .venv/bin/activate on macOS/Linux)
pip install -r requirements-dev.txt
uvicorn app.main:app --reload
pytest                      # tests
```
API docs at http://localhost:8000/docs.

Data is kept in `backend/bnb.db` (SQLite), created and filled with the examples on
first start. Delete the file to start over, or set `DATABASE_URL` to use another database.
There are no migrations yet, so delete the file after a change to the tables. The tables
changed with accounts and host listings, so delete an older `bnb.db` before starting.

Photos are saved in `backend/uploads/` (set `UPLOADS_DIR` to use another folder).

Set `SECURE_COOKIES=1` when the site is served over HTTPS, so the sign-in cookie is only sent securely.

## Demo data
About 100 extra made-up places (ids `demo-001` to `demo-100`, in all four languages) can be
loaded for testing, into the database from `DATABASE_URL`:
```
cd backend
python -m app.load_demo_places            # add them (ids already there are skipped)
python -m app.load_demo_places --remove   # delete them again, except any that have bookings
```

## Frontend
```
cd frontend
npm install
npm run dev
npm test       # translation checks
```
App at http://localhost:5173. Requests to `/api` are proxied to the backend.

## Checks
The backend tests, frontend tests and frontend build run on GitHub on every pull request
(and on pushes to `main` and `staging`), from `.github/workflows/ci.yml`.

## Adding a language
1. Copy `frontend/src/i18n/en.js` and translate it.
2. List it in `frontend/src/i18n/languages.js`, with its reading direction.
3. Add its place, city and type text and search words in `backend/app/data.py`.

## Smart search
Searches of three or more words go to Claude Haiku (`claude-haiku-5-5`), which turns
them into filters; the database does the actual search. It understands Arabic dialects,
Arabic in Latin letters (Arabizi), English slang, French and German. Short searches and
any failure use free built-in rules instead.

- Turn it on: `ant auth login`, or set `ANTHROPIC_API_KEY` for the backend.
- `AI_SEARCH=off` turns it off; `AI_SEARCH_DAILY_LIMIT` caps calls per day (default 1000).
- Answers are kept in memory, so a repeated search costs nothing.
- Only the search text is sent, never who is searching.
- `python -m app.check_ai_search` (from `backend/`) scores the model on the dialect and
  slang examples in `backend/tests/search_examples.json`. Each run costs a fraction of a cent.

## View-only demo website
A copy of the site that needs no server, for sharing: places, photos, map and the
assistant screen work; signing in, booking and messages say it's a demo.
```
python tools/build_demo_data.py frontend/public/demo-data   # from the repo root, with the backend's Python
cd frontend && npm run build:demo                           # writes frontend/dist-demo
```
It is published to GitHub Pages from the `gh-pages` branch: copy `frontend/dist-demo` there.
