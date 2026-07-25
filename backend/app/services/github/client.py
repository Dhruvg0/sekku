"""GitHub API client utilities for Sekku."""

from __future__ import annotations

import asyncio
import os
import re

from github import Github
from github.GithubException import BadCredentialsException, GithubException, UnknownObjectException
from github.Repository import Repository


class GitHubServiceError(Exception):
    """Base exception for GitHub service failures."""


class GitHubConfigurationError(GitHubServiceError):
    """Raised when GitHub service configuration is invalid or incomplete."""


class GitHubRepositoryError(GitHubServiceError):
    """Raised when a repository cannot be fetched or accessed."""


class GitHubClient:
    """Thin async wrapper around the PyGithub client."""

    _REPO_URL_PATTERN = re.compile(
        r"^https://github\.com/(?P<owner>[^/]+)/(?P<repo>[^/]+?)(?:\.git)?(?:/tree/(?P<branch>.+))?/?$"
    )

    def __init__(self, token: str | None = None) -> None:
        """Create a GitHub client using the configured token."""

        from app.core.config import get_settings
        settings = get_settings()

        self._token = token or settings.github_token or os.getenv("GITHUB_TOKEN")
        if not self._token:
            raise GitHubConfigurationError("GITHUB_TOKEN is required to access the GitHub API.")

        self._api_base_url = settings.github_api_base_url or os.getenv("GITHUB_API_BASE_URL", "https://api.github.com")
        self._github = Github(login_or_token=self._token, base_url=self._api_base_url)
        self._requested_branch: str | None = None

    @property
    def requested_branch(self) -> str | None:
        """Return the branch parsed from the most recent repository URL."""

        return self._requested_branch

    def parse_url(self, url: str) -> tuple[str, str, str | None]:
        """Parse a supported GitHub repository URL into owner, repo, and branch."""

        match = self._REPO_URL_PATTERN.match(url.strip())
        if not match:
            raise GitHubRepositoryError(
                "Invalid GitHub URL. Expected formats like "
                "'https://github.com/owner/repo' or 'https://github.com/owner/repo/tree/branch'."
            )

        owner = match.group("owner")
        name = match.group("repo")
        branch = match.group("branch")
        return owner, name, branch

    async def get_repo(self, url: str) -> Repository:
        """Fetch and validate a GitHub repository from a public URL."""

        owner, name, branch = self.parse_url(url)
        self._requested_branch = branch
        full_name = f"{owner}/{name}"

        try:
            repo = await asyncio.to_thread(self._github.get_repo, full_name)
        except BadCredentialsException as exc:
            raise GitHubConfigurationError("GitHub authentication failed. Check the configured GITHUB_TOKEN.") from exc
        except UnknownObjectException as exc:
            raise GitHubRepositoryError(
                f"Repository '{full_name}' was not found or is private for the configured token."
            ) from exc
        except GithubException as exc:
            raise GitHubRepositoryError(f"GitHub API error while fetching '{full_name}': {exc.data}") from exc

        if branch:
            try:
                await asyncio.to_thread(repo.get_branch, branch)
            except UnknownObjectException as exc:
                raise GitHubRepositoryError(
                    f"Branch '{branch}' was not found in repository '{full_name}'."
                ) from exc
            except GithubException as exc:
                raise GitHubRepositoryError(
                    f"GitHub API error while checking branch '{branch}' in '{full_name}': {exc.data}"
                ) from exc

        return repo
