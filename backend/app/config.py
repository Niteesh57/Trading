import os
from pathlib import Path

# Paths
BASE_DIR = Path(__file__).resolve().parent.parent.parent
DEFAULT_DB_PATH = BASE_DIR / "WorkAround" / "trading.db"

DATABASE_PATH = Path(os.getenv("DATABASE_PATH", str(DEFAULT_DB_PATH)))

# Database Config (Azure SQL with automatic fallback to SQLite)
DB_TYPE = os.getenv("DB_TYPE", "mssql")  # 'mssql' or 'sqlite'
DB_SERVER = os.getenv("DB_SERVER", "trading1.database.windows.net")
DB_PORT = int(os.getenv("DB_PORT", "1433"))
DB_USER = os.getenv("DB_USER", "trading1")
DB_PASSWORD = os.getenv("DB_PASSWORD", "nagi@123")
DB_NAME = os.getenv("DB_NAME", "tradingdb")

# Server Config (Cloud Run injects PORT, default 8080)
HOST = os.getenv("HOST", "0.0.0.0")
PORT = int(os.getenv("PORT", "8080"))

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
