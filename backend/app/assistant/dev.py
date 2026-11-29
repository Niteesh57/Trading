"""Standalone assistant API for a local Vite session sharing the market server's authentication and database."""
from fastapi import FastAPI

from .router import router

app = FastAPI(title="Market assistant development API")
app.include_router(router)
