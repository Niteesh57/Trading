# ==============================================================================
# Stage 1: Build the React + Vite Frontend
# ==============================================================================
FROM node:20-alpine AS frontend-builder

WORKDIR /build/frontend

# Frontend build-time environment variables
ENV VITE_API_BASE_URL=/api \
    VITE_BACKEND_URL=http://127.0.0.1:8000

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

# Prevent Python from writing .pyc files and buffer stdout/stderr.
# All environment variables, including secrets, are embedded here (private repository deployment),
# mirroring backend/.env. PORT and FRONTEND_DIST are pinned for the container. Runtime values
# (docker run -e / --env-file, Cloud Run env vars) override these.
ENV PYTHONUNBUFFERED=1 \
    PYTHONDONTWRITEBYTECODE=1 \
    PORT=8080 \
    HOST=0.0.0.0 \
    DB_MODE=supabase \
    DATABASE_URL="postgresql://postgres.pcbtqkftqbgtnelginzo:nagireddy%40123@aws-0-us-east-2.pooler.supabase.com:5432/postgres" \
    JWT_SECRET_KEY=quantpulse-ultra-secure-jwt-secret-2026-key-trading \
    JWT_ALGORITHM=HS256 \
    ACCESS_TOKEN_EXPIRE_MINUTES=1440 \
    FINNHUB_API_KEY=d3bm6f1r01qqg7bv6regd3bm6f1r01qqg7bv6rf0 \
    FRONTEND_DIST=/app/frontend/dist \
    CORS_ORIGINS="*" \
    CACHE_TTL_HISTORY=120 \
    CACHE_TTL_OVERVIEW=300 \
    CACHE_TTL_OPTIONS=300 \
    CACHE_TTL_FINANCIALS=3600 \
    CACHE_TTL_NEWS=600

WORKDIR /app

LABEL org.opencontainers.image.version="1.81"

# Assistant defaults mirrored from backend/.env for this private repository.
# Runtime Docker / Compose / Cloud Run environment variables override these.
# ASSISTANT_DEV_URL is Vite-only and is not needed in the production image.
ENV ASSISTANT_BASE_URL="https://integrate.api.nvidia.com/v1" \
    ASSISTANT_MODEL="nvidia/nemotron-3.5-super-vl-120b-a12b" \
    ASSISTANT_API_KEY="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" \
    ASSISTANT_REASONING_EFFORT="low" \
    ASSISTANT_TRANSCRIPTION_MODEL="" \
    ASSISTANT_SPEECH_MODEL="" \
    ASSISTANT_VOICE="alloy" \
    ASSISTANT_VOICES=""

# Install system dependencies (curl for container healthcheck)
RUN apt-get update && apt-get install -y --no-install-recommends \
    curl \
    && rm -rf /var/lib/apt/lists/*

# Install python dependencies
COPY backend/requirements.txt ./
RUN pip install --no-cache-dir -r requirements.txt

# Copy backend application, including backend/.env (the current environment file)
COPY backend/ ./backend/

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
