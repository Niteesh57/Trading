import os
from pathlib import Path
from dotenv import load_dotenv

# Locate and load .env files
BACKEND_DIR = Path(__file__).resolve().parent.parent
ROOT_DIR = BACKEND_DIR.parent

# 1. Attempt loading backend/.env
if (BACKEND_DIR / ".env").exists():
    load_dotenv(BACKEND_DIR / ".env", override=False)

# 2. Also check project root .env
if (ROOT_DIR / ".env").exists():
    load_dotenv(ROOT_DIR / ".env", override=False)

# 3. Fallback generic load_dotenv for execution environment
load_dotenv(override=False)

# Paths
BASE_DIR = ROOT_DIR

# Database Config
# DB_MODE=local    -> SQLite file at LOCAL_DB_PATH (default: <repo>/trading.db)
# anything else    -> Supabase Postgres at DATABASE_URL (required)
# There is no automatic fallback between the two.
DB_MODE = os.getenv("DB_MODE", "supabase").strip().lower()
LOCAL_DB_PATH = Path(os.getenv("LOCAL_DB_PATH", str(ROOT_DIR / "trading.db"))).resolve()
DATABASE_URL = os.getenv("DATABASE_URL", "").strip()

# JWT Security Config
JWT_SECRET_KEY = os.getenv("JWT_SECRET_KEY", "quantpulse-ultra-secure-jwt-secret-2026-key-trading")
JWT_ALGORITHM = os.getenv("JWT_ALGORITHM", "HS256")
ACCESS_TOKEN_EXPIRE_MINUTES = int(os.getenv("ACCESS_TOKEN_EXPIRE_MINUTES", "1440"))  # 24 hours

# Server Config (Cloud Run injects PORT, default 8080)
HOST = os.getenv("HOST", "0.0.0.0")
PORT = int(os.getenv("PORT", "8080"))

# Static frontend assets directory
DEFAULT_FRONTEND_DIST = ROOT_DIR / "frontend" / "dist"
FRONTEND_DIST = Path(os.getenv("FRONTEND_DIST", str(DEFAULT_FRONTEND_DIST)))

# CORS configuration
env_cors = os.getenv("CORS_ORIGINS")
if env_cors:
    CORS_ORIGINS = [origin.strip() for origin in env_cors.split(",") if origin.strip()]
else:
    CORS_ORIGINS = [
        "http://localhost:5173",
        "http://127.0.0.1:5173",
        "http://localhost:3000",
        "http://127.0.0.1:3000",
        "*"
    ]

# External API Keys & Cloud Services
FINNHUB_API_KEY = os.getenv("FINNHUB_API_KEY", "d3bm6f1r01qqg7bv6regd3bm6f1r01qqg7bv6rf0")

# Cache TTL in seconds
CACHE_TTL_HISTORY = int(os.getenv("CACHE_TTL_HISTORY", "120"))        # 2 minutes for price history
CACHE_TTL_OVERVIEW = int(os.getenv("CACHE_TTL_OVERVIEW", "300"))       # 5 minutes for overview stats
CACHE_TTL_OPTIONS = int(os.getenv("CACHE_TTL_OPTIONS", "300"))        # 5 minutes for options chain
CACHE_TTL_FINANCIALS = int(os.getenv("CACHE_TTL_FINANCIALS", "3600")) # 1 hour for quarterly / annual financials
CACHE_TTL_NEWS = int(os.getenv("CACHE_TTL_NEWS", "600"))              # 10 minutes for news
CACHE_TTL_CALENDAR = int(os.getenv("CACHE_TTL_CALENDAR", "21600"))    # 6 hours for market calendar events

