"""Middleware registration for the Sekku backend."""

from __future__ import annotations

from uuid import uuid4

from fastapi import FastAPI, Request, Response
from fastapi.middleware.cors import CORSMiddleware
from fastapi.middleware.gzip import GZipMiddleware

from .config import Settings
from .exceptions import register_exception_handlers


def configure_middleware(app: FastAPI, settings: Settings) -> None:
    """Register CORS, gzip, request ID, and exception handlers."""

    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.allowed_origins,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )
    app.add_middleware(GZipMiddleware, minimum_size=settings.gzip_minimum_size)

    @app.middleware("http")
    async def request_id_middleware(request: Request, call_next) -> Response:
        """Attach a request ID to request state and the outgoing response."""

        request_id = request.headers.get(settings.request_id_header) or str(uuid4())
        request.state.request_id = request_id
        response = await call_next(request)
        response.headers[settings.request_id_header] = request_id
        return response

    register_exception_handlers(app)
