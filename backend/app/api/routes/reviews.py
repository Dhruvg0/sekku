"""Repository review routes for Sekku."""

from __future__ import annotations

import hashlib
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field, HttpUrl

from app.api.dependencies import get_current_user, get_database, get_optional_current_user
from app.core.exceptions import ConfigurationError
from app.services.github import GitHubService
from app.services.github.client import (
    GitHubConfigurationError,
    GitHubRepositoryError,
    GitHubServiceError,
)
from app.services.llm import LLMReviewService, ReviewFinding, ReviewResult
from app.services.rag import ChunkRecord, RAGService
from app.services.database import DatabaseService

router = APIRouter(prefix="/api/v1/reviews", tags=["reviews"])
_github_service: GitHubService | None = None
_llm_service: LLMReviewService | None = None
_rag_service: RAGService | None = None

Severity = Literal["CRITICAL", "WARNING", "INFO"]


class ReviewRequest(BaseModel):
    """Request payload for a full repository review."""

    github_url: HttpUrl = Field(..., description="GitHub repository URL to review.")


class CategorizedFinding(ReviewFinding):
    """A review finding annotated with its category."""

    category: str = Field(..., description="Review category that produced this finding.")


class CategoryScore(BaseModel):
    """Score summary for an individual review category."""

    score: int = Field(..., ge=0, le=100, description="Category score from 0 to 100.")
    findings_count: int = Field(..., ge=0, description="Number of findings in this category.")
    severity_breakdown: dict[Severity, int] = Field(
        ...,
        description="Finding counts broken down by severity.",
    )


class ReviewResponse(BaseModel):
    """Aggregated review response returned by the Sekku reviews endpoint."""

    github_url: HttpUrl = Field(..., description="GitHub repository URL that was analyzed.")
    overall_score: int = Field(..., ge=0, le=100, description="Overall score from 0 to 100.")
    summary: str = Field(..., description="Human-readable summary of the review result.")
    category_scores: dict[str, CategoryScore] = Field(
        default_factory=dict,
        description="Per-category score breakdown.",
    )
    findings: list[CategorizedFinding] = Field(
        default_factory=list,
        description="Flattened findings from all review categories.",
    )
    repository: dict[str, object] = Field(
        default_factory=dict,
        description="Repository metadata from the GitHub fetch step.",
    )
    cache: dict[str, bool] = Field(
        default_factory=dict,
        description="Cache usage flags for repository chunks and review results.",
    )
    saved_review_id: int | None = Field(default=None, description="Persisted review ID for authenticated users.")


class ReviewHistoryItem(BaseModel):
    """Persisted review list item."""

    id: int
    github_url: str
    repository: dict[str, object]
    overall_score: int
    created_at: str
    findings_count: int


def get_github_service() -> GitHubService:
    """Create the shared GitHub service lazily."""

    global _github_service
    if _github_service is None:
        _github_service = GitHubService()
    return _github_service


def get_llm_service() -> LLMReviewService:
    """Create the shared LLM review service lazily."""

    global _llm_service
    if _llm_service is None:
        _llm_service = LLMReviewService()
    return _llm_service


def get_rag_service() -> RAGService:
    """Create the shared RAG service lazily."""

    global _rag_service
    if _rag_service is None:
        _rag_service = RAGService()
    return _rag_service


@router.get("/status", status_code=status.HTTP_200_OK)
async def reviews_status() -> dict[str, str]:
    """Expose a lightweight status endpoint for the reviews module."""

    return {"status": "ready", "message": "Reviews endpoint is available."}


@router.post("", response_model=ReviewResponse, status_code=status.HTTP_200_OK)
async def review_repository(
    payload: ReviewRequest,
    user: dict[str, object] | None = Depends(get_optional_current_user),
    database: DatabaseService = Depends(get_database),
) -> ReviewResponse:
    """Fetch, cache, review, and aggregate a GitHub repository analysis."""

    github_url = str(payload.github_url)

    try:
        github_service = get_github_service()
        rag_service = get_rag_service()
        llm_service = get_llm_service()

        fetch_result = await github_service.analyze_repo(github_url)
        source_fingerprint = _fingerprint_files(fetch_result.files)
        cached_reviews = await rag_service.get_cached_review_results(github_url, source_fingerprint)
        chunk_context = await rag_service.prepare_repository(github_url, fetch_result.files)
        if cached_reviews is not None:
            review_results = cached_reviews
        else:
            context_by_category = await _build_context_by_category(rag_service, github_url)
            review_results = await llm_service.review_all(fetch_result.files, context_by_category)
            await rag_service.cache_review_results(github_url, source_fingerprint, review_results)

        response = _build_review_response(
            github_url=github_url,
            review_results=review_results,
            repository=fetch_result.metadata.model_dump(),
            chunk_cache_hit=chunk_context.cached,
            review_cache_hit=cached_reviews is not None,
        )
        if user is not None:
            saved = await database.save_review(
                user_id=int(user["id"]),
                github_url=github_url,
                repository=response.repository,
                overall_score=response.overall_score,
                payload=response.model_dump(mode="json"),
            )
            response.saved_review_id = int(saved["id"])

        return response
    except (ConfigurationError, GitHubConfigurationError) as exc:
        raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail=str(exc)) from exc
    except GitHubRepositoryError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc
    except GitHubServiceError as exc:
        raise HTTPException(status_code=status.HTTP_502_BAD_GATEWAY, detail=str(exc)) from exc


@router.get("/history", response_model=list[ReviewHistoryItem], status_code=status.HTTP_200_OK)
async def review_history(
    user: dict[str, object] = Depends(get_current_user),
    database: DatabaseService = Depends(get_database),
) -> list[ReviewHistoryItem]:
    """Return review history for the signed-in user."""

    rows = await database.list_reviews_for_user(int(user["id"]))
    return [
        ReviewHistoryItem(
            id=int(row["id"]),
            github_url=str(row["github_url"]),
            repository=dict(row["repository"]),
            overall_score=int(row["overall_score"]),
            created_at=str(row["created_at"]),
            findings_count=len(row["payload"].get("findings", [])),
        )
        for row in rows
    ]


def _build_review_response(
    github_url: str,
    review_results: dict[str, ReviewResult],
    repository: dict[str, object],
    chunk_cache_hit: bool,
    review_cache_hit: bool,
) -> ReviewResponse:
    """Aggregate per-category review outputs into the API response shape."""

    category_scores = {
        category: _score_category(result.findings)
        for category, result in review_results.items()
    }
    flattened_findings = _flatten_findings(review_results)
    overall_score = _score_overall(category_scores)
    summary = _build_summary(overall_score, flattened_findings, repository)

    return ReviewResponse(
        github_url=github_url,
        overall_score=overall_score,
        summary=summary,
        category_scores=category_scores,
        findings=flattened_findings,
        repository=repository,
        cache={
            "repo_chunks_hit": chunk_cache_hit,
            "review_results_hit": review_cache_hit,
        },
    )


def _flatten_findings(review_results: dict[str, ReviewResult]) -> list[CategorizedFinding]:
    """Flatten category-scoped findings into a single response list."""

    flattened: list[CategorizedFinding] = []
    for category, result in review_results.items():
        for finding in result.findings:
            flattened.append(CategorizedFinding(category=category, **finding.model_dump()))

    severity_order = {"CRITICAL": 0, "WARNING": 1, "INFO": 2}
    flattened.sort(key=lambda finding: (severity_order[finding.severity], finding.category, finding.file, finding.line))
    return flattened


def _score_category(findings: list[ReviewFinding]) -> CategoryScore:
    """Convert findings into a simple 0-100 category score."""

    severity_breakdown: dict[Severity, int] = {
        "CRITICAL": 0,
        "WARNING": 0,
        "INFO": 0,
    }
    for finding in findings:
        severity_breakdown[finding.severity] += 1

    penalty = (
        severity_breakdown["CRITICAL"] * 25
        + severity_breakdown["WARNING"] * 10
        + severity_breakdown["INFO"] * 3
    )
    return CategoryScore(
        score=max(0, 100 - penalty),
        findings_count=len(findings),
        severity_breakdown=severity_breakdown,
    )


def _score_overall(category_scores: dict[str, CategoryScore]) -> int:
    """Average category scores into a single overall score."""

    if not category_scores:
        return 100
    return round(sum(score.score for score in category_scores.values()) / len(category_scores))


def _fingerprint_files(files: list[object]) -> str:
    """Create a stable fingerprint for the fetched source snapshot."""

    digest = hashlib.sha256()
    for repo_file in sorted(files, key=lambda item: item.path):
        digest.update(repo_file.path.encode("utf-8"))
        digest.update(b"\0")
        digest.update(repo_file.content.encode("utf-8", errors="ignore"))
        digest.update(b"\0")
    return digest.hexdigest()


async def _build_context_by_category(rag_service: RAGService, github_url: str) -> dict[str, str]:
    """Retrieve semantic context for each review lens."""

    queries = {
        "security": "authentication authorization validation secrets injection user input permissions",
        "performance": "expensive loops blocking io database queries rendering memory caching concurrency",
        "architecture": "module boundaries dependencies services state management configuration abstractions",
        "code_quality": "error handling duplication naming tests maintainability confusing control flow",
    }
    contexts: dict[str, str] = {}
    for category, query in queries.items():
        chunks = await rag_service.search_repository(github_url, query, limit=5)
        contexts[category] = _format_context_chunks(chunks)
    return contexts


def _format_context_chunks(chunks: list[ChunkRecord]) -> str:
    """Convert retrieved chunks into compact prompt context."""

    if not chunks:
        return "No additional repository context retrieved."

    formatted = []
    for chunk in chunks:
        content = chunk.content[:1200]
        formatted.append(f"CONTEXT: {chunk.path}:{chunk.start_line}\n```\n{content}\n```")
    return "\n\n".join(formatted)


def _build_summary(
    overall_score: int,
    findings: list[CategorizedFinding],
    repository: dict[str, object],
) -> str:
    """Build a concise deterministic summary for UI and history."""

    repo_name = f"{repository.get('owner', 'repository')}/{repository.get('name', 'unknown')}"
    critical_count = sum(1 for finding in findings if finding.severity == "CRITICAL")
    warning_count = sum(1 for finding in findings if finding.severity == "WARNING")
    if not findings:
        return f"{repo_name} looks healthy with a score of {overall_score} and no high-signal findings."
    return (
        f"{repo_name} scored {overall_score}. Sekku found {len(findings)} issues, "
        f"including {critical_count} critical and {warning_count} warning findings."
    )
