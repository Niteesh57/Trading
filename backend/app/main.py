import uvicorn
from pathlib import Path
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from fastapi.responses import FileResponse, JSONResponse
from .config import CORS_ORIGINS, HOST, PORT, FRONTEND_DIST
from .routers.stocks_router import router as stocks_router
from .routers.ticker_router import router as ticker_router
from .routers.investors_router import router as investors_router
from .routers.indices_router import router as indices_router
from .routers.calendar_router import router as calendar_router
from .routers.news_router import router as news_router
from .routers.websocket_router import router as websocket_router
from .routers.scanner_router import router as scanner_router
from .routers.auth_router import router as auth_router
from .routers.indicator_router import router as indicator_router
from .routers.watchlist_router import router as watchlist_router
from .routers.drawings_router import router as drawings_router
from .routers.portfolio_router import router as portfolio_router
from .routers.strategy_router import router as strategy_router
from .routers.admin_router import router as admin_router
from .routers.premium_router import router as premium_router
from .assistant.router import router as assistant_router

from contextlib import asynccontextmanager
import threading
from .services.indices_service import warm_up_indices_cache
from .services.live_market_service import live_market_hub
from .db.database import check_db_health, get_engine, prewarm_pool
from .db.migrate import auto_migrate

@asynccontextmanager
async def lifespan(app: FastAPI):
    # Bring the database schema up to date with db/schema.py.
    # Fails startup if the configured database is unreachable (no fallback).
    auto_migrate(get_engine())
    # Warm the indices cache and a few database connections in the background.
    threading.Thread(target=warm_up_indices_cache, daemon=True, name="startup-warmup").start()
    threading.Thread(target=prewarm_pool, daemon=True, name="db-prewarm").start()
    # Live market streaming hub starts on-demand when users open a chart
    yield
    # Clean up live market hub on shutdown if active
    await live_market_hub.stop()

app = FastAPI(
    title="Market Intelligence & Technicals API",
    description="High-performance backend powered by Supabase Postgres and Yahoo Finance",
    version="1.0.0",
    lifespan=lifespan
)

# CORS Middleware
app.add_middleware(
    CORSMiddleware,
    allow_origins=CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Include Routers
app.include_router(auth_router)
app.include_router(assistant_router)
app.include_router(indicator_router)
app.include_router(strategy_router)
app.include_router(admin_router)
app.include_router(premium_router)
app.include_router(watchlist_router)
app.include_router(drawings_router)
app.include_router(portfolio_router)
app.include_router(stocks_router)
app.include_router(ticker_router)
app.include_router(indices_router)
app.include_router(investors_router)
app.include_router(calendar_router)
app.include_router(news_router)
app.include_router(websocket_router)
app.include_router(scanner_router)


@app.get("/api/health")
def health_check():
    health = check_db_health()
    return JSONResponse(health, status_code=200 if health["connected"] else 503)

# ============================================================================
# Frontend SPA & Static Assets Serving (Cloud Run Single-Container Deployment)
# ============================================================================
if FRONTEND_DIST.exists() and (FRONTEND_DIST / "index.html").exists():
    if (FRONTEND_DIST / "assets").exists():
        app.mount("/assets", StaticFiles(directory=str(FRONTEND_DIST / "assets")), name="assets")

    @app.get("/{full_path:path}")
    async def serve_spa(full_path: str):
        # Do not catch API endpoints or documentation
        if full_path.startswith("api/") or full_path == "api" or full_path in ("docs", "redoc", "openapi.json"):
            raise HTTPException(status_code=404, detail="API endpoint not found")
        
        file_path = FRONTEND_DIST / full_path
        if file_path.is_file():
            return FileResponse(file_path)
        return FileResponse(FRONTEND_DIST / "index.html")
else:
    @app.get("/")
    def root():
        return {
            "service": "Market Intelligence API",
            "docs_url": "/docs",
            "health_url": "/api/health"
        }

if __name__ == "__main__":
    uvicorn.run("backend.app.main:app", host=HOST, port=PORT, reload=True)
