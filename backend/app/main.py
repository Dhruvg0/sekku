"""FastAPI application factory for the Sekku backend."""

from __future__ import annotations

from fastapi import FastAPI

from app.api.routes.auth import router as auth_router
from app.api.routes.github import router as github_router
from app.api.routes.reviews import router as reviews_router
from app.api.routes.system import router as system_router
from app.core.config import get_settings
from app.core.lifespan import app_lifespan
from app.core.logging import configure_logging
from app.core.middleware import configure_middleware


def create_app() -> FastAPI:
    """Build and configure the FastAPI application instance."""

    settings = get_settings()
    configure_logging(settings)

    app = FastAPI(
        title=settings.app_name,
        debug=settings.debug,
        lifespan=app_lifespan,
    )
    app.state.settings = settings

    configure_middleware(app, settings)
    app.include_router(system_router)
    app.include_router(auth_router)
    app.include_router(reviews_router)
    app.include_router(github_router)
    return app


app = create_app()
