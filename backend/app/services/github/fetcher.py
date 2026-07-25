"""Repository fetching and filtering logic for GitHub source files."""

from __future__ import annotations

import asyncio
import base64
import os
from pathlib import PurePosixPath
from typing import Any, Callable, TypeVar

from github.ContentFile import ContentFile
from github.GithubException import GithubException, RateLimitExceededException, UnknownObjectException
from github.Repository import Repository

from .client import GitHubRepositoryError
from .models import FetchResult, RepoFile, RepoMetadata
from .parser import LanguageParser

T = TypeVar("T")


class RepoFetcher:
    """Fetches and filters repository files that are suitable for review."""

    def __init__(self, parser: LanguageParser | None = None) -> None:
        """Initialize the fetcher with parser and environment-driven settings."""

        self._parser = parser or LanguageParser()
        self._allowed_extensions = self._read_csv_env(
            "GITHUB_ALLOWED_EXTENSIONS",
            ".py,.js,.ts,.jsx,.tsx",
        )
        self._skipped_path_parts = set(
            self._read_csv_env(
                "GITHUB_SKIPPED_PATHS",
                "node_modules,.git,build,dist",
            )
        )
        self._max_file_lines = int(os.getenv("GITHUB_MAX_FILE_LINES", "500"))
        self._max_retries = int(os.getenv("GITHUB_MAX_RETRIES", "3"))
        self._retry_delay_seconds = float(os.getenv("GITHUB_RETRY_DELAY_SECONDS", "1"))
        self.fetched_count = 0
        self.skipped_count = 0

    async def fetch(self, repo: Repository, branch: str = "main") -> FetchResult:
        """Fetch repository files recursively and return a filtered result."""

        self.fetched_count = 0
        self.skipped_count = 0
        files: list[RepoFile] = []
        languages: set[str] = set()

        try:
            tree = await self._call_with_retry(repo.get_git_tree, branch, recursive=True)
        except UnknownObjectException as exc:
            raise GitHubRepositoryError(
                f"Unable to load repository tree for branch '{branch}'."
            ) from exc
        except GithubException as exc:
            raise GitHubRepositoryError(
                f"GitHub API error while reading repository tree for branch '{branch}': {exc.data}"
            ) from exc

        blobs = [entry for entry in tree.tree if entry.type == "blob"]
        total_files = len(blobs)

        for entry in blobs:
            path = entry.path
            if self._should_skip_path(path) or self._should_skip_filename(path):
                self.skipped_count += 1
                continue

            suffix = PurePosixPath(path).suffix.lower()
            if suffix not in self._allowed_extensions:
                self.skipped_count += 1
                continue

            content_file = await self._get_file_contents(repo, path, branch)
            if content_file is None:
                self.skipped_count += 1
                continue

            content = self._decode_content(content_file)
            if content is None:
                self.skipped_count += 1
                continue

            line_count = self._count_lines(content)
            if line_count > self._max_file_lines:
                self.skipped_count += 1
                continue

            repo_file = RepoFile(
                filename=PurePosixPath(path).name,
                path=path,
                content=content,
                language=self._parser.detect_language(path),
                size_lines=line_count,
            )
            files.append(repo_file)
            languages.add(repo_file.language)
            self.fetched_count += 1

        metadata = RepoMetadata(
            owner=repo.owner.login,
            name=repo.name,
            branch=branch,
            total_files=total_files,
            filtered_files=len(files),
            languages_found=sorted(languages),
        )
        return FetchResult(metadata=metadata, files=files)

    async def _call_with_retry(self, func: Callable[..., T], *args: Any, **kwargs: Any) -> T:
        """Run a blocking GitHub API call with simple rate-limit retries."""

        attempt = 0
        while True:
            try:
                return await asyncio.to_thread(func, *args, **kwargs)
            except RateLimitExceededException:
                attempt += 1
                if attempt >= self._max_retries:
                    raise
                await asyncio.sleep(self._retry_delay_seconds * attempt)
            except GithubException as exc:
                if exc.status == 403 and attempt + 1 < self._max_retries:
                    attempt += 1
                    await asyncio.sleep(self._retry_delay_seconds * attempt)
                    continue
                raise

    async def _get_file_contents(
        self,
        repo: Repository,
        path: str,
        branch: str,
    ) -> ContentFile | None:
        """Fetch a single file from GitHub and ignore unexpected content shapes."""

        try:
            content = await self._call_with_retry(repo.get_contents, path, ref=branch)
        except UnknownObjectException:
            return None

        if isinstance(content, list):
            return None
        return content

    def _decode_content(self, content_file: ContentFile) -> str | None:
        """Decode GitHub base64 file content and reject binary payloads."""

        if content_file.encoding != "base64" or not content_file.content:
            return None

        try:
            raw_content = base64.b64decode(content_file.content)
        except Exception:
            return None

        if b"\x00" in raw_content:
            return None

        try:
            return raw_content.decode("utf-8")
        except UnicodeDecodeError:
            return None

    def _should_skip_path(self, path: str) -> bool:
        """Return ``True`` when a file lives inside a skipped directory."""

        path_parts = set(PurePosixPath(path).parts[:-1])
        return any(part in self._skipped_path_parts for part in path_parts)

    def _should_skip_filename(self, path: str) -> bool:
        """Return ``True`` when a file name matches known skipped patterns."""

        lowered_path = path.lower()
        return lowered_path.endswith(".min.js")

    def _count_lines(self, content: str) -> int:
        """Count lines in file content in a newline-tolerant way."""

        if not content:
            return 0
        return len(content.splitlines())

    def _read_csv_env(self, key: str, default: str) -> set[str]:
        """Read a comma-separated environment variable into a normalized set."""

        value = os.getenv(key, default)
        return {item.strip().lower().rstrip("/") for item in value.split(",") if item.strip()}
