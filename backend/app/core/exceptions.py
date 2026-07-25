"""Domain exception hierarchy and FastAPI exception wiring."""

from __future__ import annotations

from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse


class SekkuError(Exception):
    """Base exception for application-level failures."""

    status_code = 500
    code = "sekku_error"

    def __init__(self, message: str) -> None:
        """Store a human-readable error message."""

        super().__init__(message)
        self.message = message


class ConfigurationError(SekkuError):
    """Raised when runtime configuration is invalid."""

    status_code = 500
    code = "configuration_error"


class AuthenticationError(SekkuError):
    """Raised when authentication fails."""

    status_code = 401
    code = "authentication_error"


class ConflictError(SekkuError):
    """Raised when a resource already exists."""

    status_code = 409
    code = "conflict"


class ExternalServiceError(SekkuError):
    """Raised when a downstream dependency fails."""

    status_code = 502
    code = "external_service_error"


async def sekku_error_handler(_: Request, exc: SekkuError) -> JSONResponse:
    """Render domain exceptions as consistent JSON responses."""

    return JSONResponse(
        status_code=exc.status_code,
        content={"error": {"code": exc.code, "message": exc.message}},
    )


async def unhandled_error_handler(_: Request, exc: Exception) -> JSONResponse:
    """Render unexpected exceptions as generic JSON responses."""

    return JSONResponse(
        status_code=500,
        content={"error": {"code": "internal_server_error", "message": str(exc)}},
    )


def register_exception_handlers(app: FastAPI) -> None:
    """Attach application exception handlers to a FastAPI app."""

    app.add_exception_handler(SekkuError, sekku_error_handler)
    app.add_exception_handler(Exception, unhandled_error_handler)
