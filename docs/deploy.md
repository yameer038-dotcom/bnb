# Putting the app online

The app runs as **one container**: FastAPI answers `/api/...` and also serves the built
React app (every other path returns the page, so links like `/place/courtyard-house` work).
The `Dockerfile` at the repo root builds the frontend with Node 22, then runs the backend on
Python 3.12 as a non-root user.

> **Untested:** Docker was not installed on the machine where this was written, so the image
> has never been built. The parts it relies on were checked without Docker: the backend tests
> pass, and a local `uvicorn` run served the built `frontend/dist/index.html`, its assets and
> the API from one port.

## Run the container locally

```sh
docker build -t bnb .
docker run --rm -p 8000:8000 -v bnb-data:/data bnb
```

Then open http://localhost:8000. The named volume `bnb-data` keeps the database between runs;
without `-v` every booking is lost when the container is removed.

Without Docker, the same setup is:

```sh
cd frontend && npm ci && npm run build
cd ../backend && uvicorn app.main:app --port 8000
```

## Settings (environment variables)

| Variable | Default in the image | What it does |
|---|---|---|
| `PORT` | `8000` | Port uvicorn listens on. Many hosts set this themselves. |
| `DATABASE_URL` | `sqlite:////data/bnb.db` | Where the database is. Four slashes mean the absolute path `/data/bnb.db`. Outside the image the default is `backend/bnb.db`. |
| `FRONTEND_DIST` | `/app/frontend/dist` | Folder of the built frontend. Outside the image the default is `../frontend/dist`, taken from `backend/`. If the folder has no `index.html`, only the API is served. |
| `CORS_ORIGINS` | `http://localhost:5173` | Comma-separated list of other sites allowed to call the API from a browser. With one container the page and the API share an address, so this is only needed for a separately hosted frontend or for local development. |
| `UPLOADS_DIR` | `/data/uploads` | Place photos. Inside the volume, so a redeploy keeps them. |
| `PRIVATE_DIR` | `/data/private` | ID photos, proof papers and patients' medical reports (`medical/`: health data). Inside the volume. **Private:** never serve it, never copy it into an image (`.dockerignore` excludes `**/private`), back it up separately and encrypted. |
| `APP_ENV` | not set | Set to `production` on the live site. The database then starts empty (no example places, cars, drivers, guides or events), the demo-account and example-data scripts refuse to run, and the app refuses to start unless `SECURE_COOKIES=1`. |
| `FORWARDED_ALLOW_IPS` | `127.0.0.1` | The proxy addresses whose `X-Forwarded-For` header is believed. The limits on login, sign-up, booking and the AI count per visitor address, so this matters: set it to your host's load balancer or proxy addresses (from the host's documentation, for example a private range such as `10.0.0.0/8`). **Never `*`**: anyone could then send a made-up address and skip every limit. If it is wrong in the other direction (the proxy not listed), every visitor seems to come from the proxy and shares one set of limits: check the log for real visitor addresses after the first deploy. |
| `API_DOCS` | `off` | `/docs` and `/openapi.json` are hidden. Set to `on` to show them. |
| `NOTIFY_BACKEND` | `log` | `log` only writes messages to the server log (development). **The live site needs `live`**: with `APP_ENV=production` the app refuses to start otherwise. Then set at least one channel below. |
| `SMTP_HOST`, `SMTP_PORT` (587), `SMTP_USER`, `SMTP_PASSWORD`, `SMTP_FROM` | not set | Email (reset codes, alerts). Any provider that offers SMTP works. `SMTP_STARTTLS=0` turns STARTTLS off. |
| `WHATSAPP_TOKEN`, `WHATSAPP_PHONE_ID`, `WHATSAPP_TEMPLATE`, `WHATSAPP_TEMPLATE_LANG` | not set | WhatsApp Cloud API (Meta). A business may only start a chat with an approved template: create one with a single body variable and give its name in `WHATSAPP_TEMPLATE`. Not yet run against a real account. |
| `SMS_WEBHOOK_URL`, `SMS_WEBHOOK_TOKEN` | not set | SMS: the app POSTs `{"to": ..., "text": ...}` as JSON (with `Authorization: Bearer <token>`) to this address; point it at your SMS provider or a small relay. |
| `GEMINI_API_KEY` | not set | The AI key for the assistant and smart search. Set it in the host's secret settings, never in a file in the repository. Without it the free rules answer. |
| `MEDICAL_AI` | not set | `1` also sends what people type to the medical trip agents to the AI service (city, date, people and budget are read better). Leave it unset for real patients: see [medical-trips-launch.md](medical-trips-launch.md), section 4. |
| `AI_MESSAGES` | not set | `1` adds "Translate" and "Suggest a reply" to the host and guest messages: a message goes to the AI service only when a person presses the button, without phone numbers, emails, links or transfer numbers, and never when it is about health. `AI_MESSAGES_DAILY_LIMIT` caps calls per day (default 500). |
| `SECURE_COOKIES` | not set | Set to `1` when the site is served over HTTPS, so login cookies are only sent over HTTPS. |

## SQLite needs a persistent disk

The database is a single file. Container file systems are wiped on every redeploy or
restart, so the host **must** mount a persistent volume or disk on `/data`, and the app must
run as a **single instance** (SQLite cannot be shared between several machines). Take regular
backups of `/data/bnb.db` and `/data/uploads`, and a separate, encrypted backup of `/data/private`.

The image runs as user `app` (uid 10001), which owns `/data`. Some hosts mount their volume
owned by root, which would hide that ownership and make the database read-only for the app.
If the first start fails with "unable to open database file" or "readonly database", that is
the cause; the host-specific fixes are noted below.

## Hosting options

Prices were read from each provider's own pages on 14 December 2026. They change often:
check again before signing up. All prices in USD.

### 1. Fly.io: cheapest always-on option

- Runs the Dockerfile directly (`fly launch`, then `fly deploy`). Volumes are created with
  `fly volumes create` and mounted with a `[mounts]` section in `fly.toml`.
- Smallest machine, `shared-cpu-1x`: **$2.19/month with 256 MB** or **$3.69/month with
  512 MB** if it runs all month. Volumes cost **$0.15/GB/month**. Daily volume snapshots
  are on by default; the first 10 GB of snapshots each month are free. No monthly platform
  fee. Outbound traffic is $0.02/GB in North America and Europe.
- Free allowance: $1 of starting credit without a card, and $5 of usage a month once a card
  is added. A 512 MB machine with a 1 GB volume (about $3.84/month) fits inside that $5.
- **Unverified:** the pricing page also says all organizations need a card on file, which
  contradicts the no-card starting credit; check when signing up. Whether Fly volumes are
  mounted root-owned (see the note above) was not checked.
- Source: https://docs.fly.io/about/pricing

### 2. Railway: simple setup, usage-based

- **Unverified:** that Railway builds from a root `Dockerfile` was not confirmed. The pricing
  and volume pages do not say so.
- Plans: Free ($0, $5 of usage a month, volumes up to 0.5 GB), Hobby ($5/month including
  $5 of usage, volumes up to 5 GB), Pro ($20/month). Usage is billed by the second: about
  $10 per GB of RAM a month, $20 per vCPU a month, and $0.15 per GB of volume a month. A
  small, mostly idle app should cost close to the included usage. That is an estimate, not
  a quote.
- Volumes: one per service, no replicas, and brief downtime on every redeploy. Railway's
  docs say images that run as a non-root user get permission errors on volumes and suggest
  setting `RAILWAY_RUN_UID=0`, which runs this image as root.
- Sources: https://railway.com/pricing, https://docs.railway.com/reference/volumes

### 3. Render: needs a paid instance for a disk

- Builds from a Dockerfile. **The free web service cannot have a persistent disk** and goes
  to sleep after 15 minutes without traffic, so it does not suit SQLite. The free tier is
  fine for a throwaway demo only, and every booking is lost on each restart.
- Cheapest paid web service: **$7/month** (512 MB, under 1 CPU). Persistent disk:
  **$0.25/GB/month**. The total for a 1 GB disk is about $7.25/month.
- **Unverified:** how disk file ownership works with a non-root image was not checked.
- Sources: https://render.com/pricing, https://render.com/docs/free

## What the owner must decide or create

- [ ] Pick a host. The options above and the price you are willing to pay will decide it.
- [ ] Create the hosting account. This needs a payment card on every option that keeps data.
- [ ] Choose a region near the users.
- [ ] Create a persistent volume or disk mounted on `/data`, at least 1 GB, and keep a single
      instance.
- [ ] Decide on the domain: the host's free subdomain or your own. Your own domain must be
      bought and its DNS pointed at the host.
- [ ] Make sure HTTPS is on (all three hosts provide it), then set `SECURE_COOKIES=1` once the
      accounts branch is merged.
- [ ] Set `CORS_ORIGINS` only if the frontend will be hosted somewhere else.
- [ ] Decide how and how often `/data/bnb.db` is backed up, and test a restore once.
- [ ] Build the image once with Docker (`docker build -t bnb .`) and fix anything that fails,
      since it has never been built.
- [ ] Before going live, sign in as an admin, open `#/medical-admin`, Clinics tab, and hide every demo
      clinic (ids `clinic-demo-1` to `clinic-demo-5`; their names say "Demo"). They are created only when
      the clinics table is first made without `APP_ENV=production`, so a database that started as a
      production one has none, but one carried over from development or staging does. The admin page
      can hide a clinic but not delete it. The medical trip pages and the assistant still describe the
      clinics as demo examples: change that wording before adding real ones
      (see `docs/medical-trips-launch.md`).
- [ ] Remember the app is a demo: bookings are pending requests and nothing is charged. Decide
      whether it may go public as it is.

## Housekeeping commands

Run from `backend/` (in the container: `docker exec <container> python -m app.<name>`):

- `python -m app.clean_photos --dry-run`, then `python -m app.clean_photos`: re-saves photos uploaded before uploads were cleaned
  (smaller, upright, without GPS data). Safe to run again.
- The server itself runs a background job every 30 minutes (closes unanswered requests, deletes old chats, ID photos, sessions
  and codes) and one every 30 seconds (sends alerts that failed the first time: they wait in the `message_queue` table and are
  tried up to 6 times).

## Medical report files

`/data/private/medical` holds patients' reports, X-ray pictures and photos (docs/medical-reports.md). The database only
records their names, so back up and restore `/data/bnb.db` and `/data/private` from the same moment. A file that a patient
or an account deletion removed is still in older backups: limit how long backups are kept, and who can open them.

These are health data. Before real patients upload any, ask a lawyer (consent, how long to keep files and backups, where
the server may be), and check that an upload is still there after a restart.
