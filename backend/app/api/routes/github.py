"""GitHub-related API routes for Sekku."""

from __future__ import annotations

from fastapi import APIRouter, HTTPException, status
from pydantic import BaseModel, Field, HttpUrl

from app.services.github import GitHubService
from app.services.github.client import (
    GitHubConfigurationError,
    GitHubRepositoryError,
    GitHubServiceError,
)
from app.services.github.models import FetchResult

router = APIRouter(prefix="/api/v1/github", tags=["github"])
_service: GitHubService | None = None


class GitHubFetchRequest(BaseModel):
    """Request body for fetching reviewable repository files."""

    github_url: HttpUrl = Field(..., description="GitHub repository URL to fetch for review.")


def get_github_service() -> GitHubService:
    """Create the shared GitHub service lazily on first use."""

    global _service
    if _service is None:
        _service = GitHubService()
    return _service


@router.post("/fetch", response_model=FetchResult, status_code=status.HTTP_200_OK)
async def fetch_github_repository(payload: GitHubFetchRequest) -> FetchResult:
    """Fetch reviewable files from a GitHub repository."""

    try:
        return await get_github_service().analyze_repo(str(payload.github_url))
    except GitHubConfigurationError as exc:
        raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail=str(exc)) from exc
    except GitHubRepositoryError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc
    except GitHubServiceError as exc:
        raise HTTPException(status_code=status.HTTP_502_BAD_GATEWAY, detail=str(exc)) from exc
