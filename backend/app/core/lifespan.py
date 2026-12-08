"""Application lifespan hooks for shared dependencies."""

from __future__ import annotations

from contextlib import asynccontextmanager

import structlog
from fastapi import FastAPI

from .config import Settings
from app.api.dependencies import get_database

logger = structlog.get_logger(__name__)


@asynccontextmanager
async def app_lifespan(app: FastAPI):
    """Manage startup and shutdown wiring for Sekku services."""

    settings: Settings = app.state.settings
    app.state.chroma = None
    app.state.supabase = None
    app.state.gemini = None
    app.state.database = get_database()
    await app.state.database.initialize()

    logger.info(
        "app.startup",
        app_name=settings.app_name,
        environment=settings.app_env,
        database_path=settings.database_path,
        chroma_persist_directory=settings.chroma_persist_directory,
        supabase_configured=bool(settings.supabase_url and settings.supabase_key),
        gemini_configured=bool(settings.gemini_api_key),
        llm_providers=settings.llm_providers,
    )

    try:
        yield
    finally:
        logger.info("app.shutdown", app_name=settings.app_name)
