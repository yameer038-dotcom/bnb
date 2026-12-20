# One container: FastAPI serves both the API (/api) and the built React app.
# Untested here (Docker was not installed when this was written); see docs/deploy.md.

# --- Stage 1: build the frontend -------------------------------------------
FROM node:22-slim AS frontend
WORKDIR /src/frontend
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci
COPY frontend/ ./
RUN npm run build

# --- Stage 2: run the backend ----------------------------------------------
FROM python:3.12-slim
ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PORT=8000 \
    API_DOCS=off \
    FORWARDED_ALLOW_IPS=127.0.0.1 \
    DATABASE_URL=sqlite:////data/bnb.db \
    UPLOADS_DIR=/data/uploads \
    PRIVATE_DIR=/data/private \
    FRONTEND_DIST=/app/frontend/dist

WORKDIR /app/backend
COPY backend/requirements.txt ./
RUN pip install --no-cache-dir -r requirements.txt

COPY backend/ ./
COPY --from=frontend /src/frontend/dist /app/frontend/dist

# A non-root user that owns only the data folder.
RUN useradd --create-home --uid 10001 app \
    && mkdir -p /data/uploads /data/private \
    && chown -R app:app /data
USER app

# The database, the place photos (/data/uploads) and the ID photos (/data/private) live here:
# mount a persistent volume or disk on /data. Back up /data/private separately and keep it private.
VOLUME ["/data"]
EXPOSE 8000

# Shell form so $PORT is read at start (hosts often set it); exec lets uvicorn get stop signals.
# --proxy-headers: the client's address comes from X-Forwarded-For, but only from the proxies listed in
# FORWARDED_ALLOW_IPS (read by uvicorn). Never "*": anyone could then fake their address and skip the limits on
# login, sign-up, booking and the AI (E2E-15). Set it to your host's proxy addresses (docs/deploy.md).
CMD exec uvicorn app.main:app --host 0.0.0.0 --port ${PORT:-8000} --proxy-headers
