# ==============================================================================
# Stage 1: Build the React + Vite Frontend
# ==============================================================================
FROM node:20-alpine AS frontend-builder

WORKDIR /build/frontend

# Frontend build-time settings. /api works when the backend serves the built app (this image).
ARG VITE_API_BASE_URL=/api
ENV VITE_API_BASE_URL=${VITE_API_BASE_URL}

# Copy dependency manifests first for layer caching
COPY frontend/package*.json ./

# Install frontend dependencies
RUN npm ci || npm install

# Copy frontend source code
COPY frontend/ ./

# Build production bundle into /build/frontend/dist
RUN npm run build

# ==============================================================================
# Stage 2: Production Python Runtime (FastAPI Backend + Static Frontend SPA)
# ==============================================================================
FROM python:3.11-slim

# No secrets are baked into this image. Configuration and credentials come from the environment at run time:
# `env_file: backend/.env` in compose.yaml, `docker run --env-file backend/.env`, or Cloud Run service variables / Secret Manager.
# Only safe, non-secret defaults are set here; runtime values override them.
ENV PYTHONUNBUFFERED=1 \
    PYTHONDONTWRITEBYTECODE=1 \
    PORT=8080 \
    HOST=0.0.0.0 \
    FRONTEND_DIST=/app/frontend/dist \
    BACKTEST_LIB_DIR=/app/frontend/src/lib \
    NODE_BIN=/usr/local/bin/node \
    JWT_ALGORITHM=HS256 \
    CACHE_TTL_HISTORY=120 \
    CACHE_TTL_OVERVIEW=300 \
    CACHE_TTL_OPTIONS=300 \
    CACHE_TTL_FINANCIALS=3600 \
    CACHE_TTL_NEWS=600 \
    ASSISTANT_DEMO=0

WORKDIR /app

LABEL org.opencontainers.image.version="1.81"

# Install system dependencies (curl for container healthcheck)
RUN apt-get update && apt-get install -y --no-install-recommends \
    curl tzdata libstdc++6 \
    && rm -rf /var/lib/apt/lists/*

# Node.js runtime for the assistant's backtest tool (backtest_runner.mjs runs the chart's own strategy code).
COPY --from=node:20-bookworm-slim /usr/local/bin/node /usr/local/bin/node

# Install python dependencies (backend, plus APScheduler for the nightly worker)
COPY backend/requirements.txt ./backend/requirements.txt
COPY worker/requirements.txt ./worker/requirements.txt
RUN cd worker && pip install --no-cache-dir -r requirements.txt

# Application code. .dockerignore keeps .env files, databases, caches and node_modules out of the image.
COPY backend/ ./backend/
COPY worker/ ./worker/

# Strategy library used by the backtest tool, as ES modules
COPY frontend/src/lib/ ./frontend/src/lib/
RUN echo '{"type": "module"}' > ./frontend/package.json

# Copy compiled frontend assets from Stage 1 into /app/frontend/dist
COPY --from=frontend-builder /build/frontend/dist ./frontend/dist

# Expose default Cloud Run port
EXPOSE 8080

# Healthcheck for container monitoring
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
    CMD curl -f http://localhost:${PORT:-8080}/api/health || exit 1

# Launch FastAPI via Uvicorn.
# Using 'exec' ensures Uvicorn receives Unix signals (SIGTERM) directly for graceful shutdown on Cloud Run.
CMD ["sh", "-c", "exec uvicorn backend.app.main:app --host 0.0.0.0 --port ${PORT:-8080} --workers 1"]
