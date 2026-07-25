"""System routes for liveness and service metadata."""

from __future__ import annotations

from fastapi import APIRouter, Request

router = APIRouter(tags=["system"])


@router.get("/")
async def root() -> dict[str, str]:
    """Return a lightweight welcome payload for the API root."""

    return {"message": "Sekku backend is running."}


@router.get("/health")
async def health() -> dict[str, str]:
    """Return a simple health check response."""

    return {"status": "ok"}


@router.get("/health/deep")
async def deep_health(request: Request) -> dict[str, object]:
    """Return startup dependency visibility from application state."""

    return {
        "status": "ok",
        "services": {
            "chroma": request.app.state.chroma is not None,
            "supabase": request.app.state.supabase is not None,
            "gemini": request.app.state.gemini is not None,
        },
    }
