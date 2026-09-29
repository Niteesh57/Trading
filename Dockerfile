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

# Prevent Python from writing .pyc files and buffer stdout/stderr
# All environment variables directly embedded for private repository deployment
ENV PYTHONUNBUFFERED=1 \
    PYTHONDONTWRITEBYTECODE=1 \
    PORT=8080 \
    HOST=0.0.0.0 \
    DB_TYPE=mssql \
    DB_SERVER=trading1.database.windows.net \
    DB_PORT=1433 \
    DB_USER=trading1 \
    DB_PASSWORD=nagi@123 \
    DB_NAME=tradingdb \
    DATABASE_PATH=/app/WorkAround/trading.db \
    FRONTEND_DIST=/app/frontend/dist \
    CORS_ORIGINS="*" \
    GEMINI_API_KEY=AQ.Ab8RN6KgWA_JI7Fa0eCDzmxSYbxppOgya2CgeXZdQRBbYTtZfQ \
    GOOGLE_CLOUD_PROJECT=jave-505605 \
    GOOGLE_CLOUD_LOCATION=us-central1 \
    GEMINI_FLASH_MODEL=gemini-2.0-flash \
    FINNHUB_API_KEY=d3bm6f1r01qqg7bv6regd3bm6f1r01qqg7bv6rf0 \
    CACHE_TTL_HISTORY=120 \
    CACHE_TTL_OVERVIEW=300 \
    CACHE_TTL_OPTIONS=300 \
    CACHE_TTL_FINANCIALS=3600 \
    CACHE_TTL_NEWS=600

WORKDIR /app

# Install system dependencies (curl for container healthcheck)
RUN apt-get update && apt-get install -y --no-install-recommends \
    curl \
    && rm -rf /var/lib/apt/lists/*

# Install python dependencies
COPY backend/requirements.txt ./
RUN pip install --no-cache-dir -r requirements.txt

# Copy backend application and WorkAround database/modules
COPY backend/ ./backend/
COPY WorkAround/ ./WorkAround/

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
