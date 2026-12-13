# SYRIAbnb (demo)

A demo of booking houses, chalets and farms in Syria, in Arabic and English.
FastAPI backend and React (Vite) frontend.

Listings are examples and no money is taken.

## Features
- Search by city or type, in Arabic or English
- Colors and landmark art change with the city or type
- Place details and booking with a 10% fee, the rest paid in cash on arrival
- ShamCash, Syriatel Cash, MTN Cash and Visa / Mastercard options (simulated)
- Feedback shared by WhatsApp or copied
- Places and booking requests kept in a database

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
There are no migrations yet, so delete the file after a change to the tables.

## Frontend
```
cd frontend
npm install
npm run dev
```
App at http://localhost:5173. Requests to `/api` are proxied to the backend.
