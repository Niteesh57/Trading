import uvicorn
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from .config import CORS_ORIGINS, HOST, PORT, DATABASE_PATH
from .routers.stocks_router import router as stocks_router
from .routers.ticker_router import router as ticker_router
from .agent.agent_router import router as agent_router

app = FastAPI(
    title="Market Intelligence & Technicals API",
    description="High-performance backend powered by SQLite universe and Yahoo Finance",
    version="1.0.0"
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
app.include_router(stocks_router)
app.include_router(ticker_router)
app.include_router(agent_router)

@app.get("/api/health")
def health_check():
    db_exists = DATABASE_PATH.exists()
    return {
        "status": "healthy",
        "database_connected": db_exists,
        "database_path": str(DATABASE_PATH)
    }

@app.get("/")
def root():
    return {
        "service": "Market Intelligence API",
        "docs_url": "/docs",
        "health_url": "/api/health"
    }

if __name__ == "__main__":
    uvicorn.run("backend.app.main:app", host=HOST, port=PORT, reload=True)
