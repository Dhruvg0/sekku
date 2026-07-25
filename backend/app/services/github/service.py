"""Main GitHub service orchestration for Sekku."""

from __future__ import annotations

import asyncio

import structlog

from .client import GitHubClient
from .fetcher import RepoFetcher
from .models import FetchResult

logger = structlog.get_logger(__name__)


class GitHubService:
    """Coordinates repository access, fetching, logging, and in-memory caching."""

    def __init__(
        self,
        client: GitHubClient | None = None,
        fetcher: RepoFetcher | None = None,
    ) -> None:
        """Initialize the GitHub service with optional client and fetcher overrides."""

        self._client = client or GitHubClient()
        self._fetcher = fetcher or RepoFetcher()
        self._cache: dict[str, FetchResult] = {}

    async def analyze_repo(self, github_url: str) -> FetchResult:
        """Fetch a repository, filter reviewable files, and cache the result."""

        cache_key = self._normalize_url(github_url)
        cached = self._cache.get(cache_key)
        if cached is not None:
            logger.info("github.cache_hit", github_url=cache_key, files=cached.metadata.filtered_files)
            return cached

        repo = await self._client.get_repo(github_url)
        branch = self._client.requested_branch or await asyncio.to_thread(lambda: repo.default_branch)
        result = await self._fetcher.fetch(repo, branch=branch)

        logger.info(
            "github.fetch_complete",
            github_url=cache_key,
            repository=result.metadata.name,
            branch=result.metadata.branch,
            total_files=result.metadata.total_files,
            fetched_files=result.metadata.filtered_files,
            skipped_files=self._fetcher.skipped_count,
            languages=result.metadata.languages_found,
        )

        self._cache[cache_key] = result
        return result

    async def fetch_repo_files(self, github_url: str) -> list[dict[str, str]]:
        """Return reviewable repository files as plain objects for downstream consumers."""

        result = await self.analyze_repo(github_url)
        return [
            {
                "filename": repo_file.filename,
                "path": repo_file.path,
                "content": repo_file.content,
                "language": repo_file.language,
            }
            for repo_file in result.files
        ]

    def _normalize_url(self, github_url: str) -> str:
        """Normalize GitHub URLs so equivalent inputs share the same cache key."""

        return github_url.strip().rstrip("/")
