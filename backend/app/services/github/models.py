"""Pydantic models for GitHub repository fetch results."""

from __future__ import annotations

from pydantic import BaseModel, Field


class RepoFile(BaseModel):
    """A source file fetched from a GitHub repository."""

    filename: str = Field(..., description="The file name without parent directories.")
    path: str = Field(..., description="The repository-relative file path.")
    content: str = Field(..., description="The decoded UTF-8 file contents.")
    language: str = Field(..., description="The detected programming language.")
    size_lines: int = Field(..., ge=0, description="Number of lines in the file.")


class RepoMetadata(BaseModel):
    """Metadata describing a repository fetch operation."""

    owner: str = Field(..., description="The GitHub repository owner or organization.")
    name: str = Field(..., description="The GitHub repository name.")
    branch: str = Field(..., description="The branch used for the fetch operation.")
    total_files: int = Field(..., ge=0, description="Total files discovered in the repository tree.")
    filtered_files: int = Field(..., ge=0, description="Files retained after filtering rules were applied.")
    languages_found: list[str] = Field(
        default_factory=list,
        description="Unique set of detected languages across retained files.",
    )


class FetchResult(BaseModel):
    """The full result of fetching reviewable files from a repository."""

    metadata: RepoMetadata
    files: list[RepoFile] = Field(default_factory=list)
