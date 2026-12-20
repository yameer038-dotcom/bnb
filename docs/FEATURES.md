# Adding a feature

Several features are built at the same time on separate branches. These rules keep
them from editing the same lines, so they merge cleanly.

## Backend
- Put a feature in its own module, `backend/app/features/<feature>.py`. Define its
  models there (on `app.db.Base`) and a FastAPI `router` with its endpoints. Every
  module in that package is imported and its `router` added automatically: don't edit
  `main.py`.
- New columns on existing tables (`places`, `users`, `bookings`) go in `models.py`
  as nullable columns, and code must handle `None` for rows made before the column
  existed. `init_db` adds missing columns to an existing database by itself.
- Prices and booking rules are computed on the server. Never trust values from the
  browser. Check ownership on every host or guest action (403 `not_yours`).
- Error responses use short codes as `detail` (for example `dates_taken`); the
  frontend turns them into text.
- Write tests first in `backend/tests/test_<feature>.py`. Use the `client` fixture and
  `tests/helpers.py`.
- `require_user`, `optional_user` and `require_admin` are in `app/auth.py`. Make an
  admin with `python -m app.make_admin EMAIL`.
- Anything that sends a message (WhatsApp, SMS, email) goes through
  `app/features/notify.py` (`send(channel, to, text)`), which only logs in development.

## Frontend
- Put a feature's text in `frontend/src/i18n/features/<feature>.js` as four exports,
  `export const en = {...}`, `ar`, `fr` and `de`, with the same keys in all four languages, and add its name to
  the list in `frontend/src/i18n/features/index.js`. The app downloads only the chosen language: `npm` builds
  `src/i18n/bundles/<language>.js` from these files before every build, dev run and test
  (`frontend/scripts/make-i18n-bundles.mjs`; the generated files are not committed).
  `npm test` checks the languages match.
- Put pages in `frontend/src/pages/` and components in `frontend/src/components/`.
  Add routes to `App.jsx` and API calls to `api.js` with as few changed lines as you can.
- Styles for a feature go at the end of `styles.css` under a comment with its name.

## Checks
- `cd backend && python -m pytest -q`
- `cd frontend && npm test && npm run build`

## Search filters
- A feature adds a search filter with `@query_filter` or `@list_filter` from `app/filters.py`
  in its own module. Both `/api/places` and `/api/search` run every filter. Parameter
  names: `guests`, `max_price`, `amenities` (comma separated), `families`, `power24`, `day_use`.
