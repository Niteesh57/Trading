"""Standalone assistant API for a local Vite session sharing the market server's authentication and database."""
from fastapi import FastAPI

from ..routers import calendar_router
from .router import router

app = FastAPI(title="Market assistant development API")
app.include_router(router)
app.include_router(calendar_router.router)
