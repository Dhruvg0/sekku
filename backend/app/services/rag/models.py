"""Pydantic models for Sekku's retrieval and cache layer."""

from __future__ import annotations

from pydantic import BaseModel, Field

from app.services.llm.models import ReviewResult


class ChunkRecord(BaseModel):
    """A chunk of repository source code stored in the vector cache."""

    chunk_id: str = Field(..., description="Unique identifier for the chunk in Chroma.")
    path: str = Field(..., description="Repository-relative path of the source file.")
    language: str = Field(..., description="Detected source language for the file.")
    content: str = Field(..., description="Chunk text content.")
    chunk_index: int = Field(..., ge=0, description="0-based index of the chunk within the file.")
    start_index: int = Field(..., ge=0, description="Character offset where this chunk starts in the file.")
    start_line: int = Field(..., ge=1, description="1-based line number where this chunk starts.")


class RepoContext(BaseModel):
    """A collection-backed representation of chunked repository content."""

    repo_url: str = Field(..., description="Repository URL used to build the context.")
    collection_name: str = Field(..., description="Chroma collection name for this repository.")
    cached: bool = Field(..., description="Whether the repository chunks already existed in cache.")
    chunks: list[ChunkRecord] = Field(default_factory=list, description="Chunk records stored for the repo.")


class CachedReviewPayload(BaseModel):
    """Serialized review results cached for a repository."""

    repo_url: str = Field(..., description="Repository URL used for the review.")
    source_fingerprint: str = Field(..., description="Fingerprint of source files used for the review.")
    results: dict[str, ReviewResult] = Field(
        default_factory=dict,
        description="Review outputs keyed by category.",
    )
