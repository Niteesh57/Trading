import os
from pathlib import Path

# Paths
BASE_DIR = Path(__file__).resolve().parent.parent.parent
DEFAULT_DB_PATH = BASE_DIR / "WorkAround" / "trading.db"

DATABASE_PATH = Path(os.getenv("DATABASE_PATH", str(DEFAULT_DB_PATH)))

# Server Config
HOST = os.getenv("HOST", "127.0.0.1")
PORT = int(os.getenv("PORT", "8000"))

# CORS
CORS_ORIGINS = [
    "http://localhost:5173",
    "http://127.0.0.1:5173",
    "http://localhost:3000",
    "http://127.0.0.1:3000",
    "*"
]

# Cache TTL in seconds
CACHE_TTL_HISTORY = 120        # 2 minutes for price history
CACHE_TTL_OVERVIEW = 300       # 5 minutes for overview stats
CACHE_TTL_OPTIONS = 300        # 5 minutes for options chain
CACHE_TTL_FINANCIALS = 3600    # 1 hour for quarterly / annual financials
CACHE_TTL_NEWS = 600           # 10 minutes for news
