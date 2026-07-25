"""Structured response models for LLM-powered code review."""

from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, Field


Severity = Literal["CRITICAL", "WARNING", "INFO"]
ReviewCategory = Literal["security", "performance", "architecture", "code_quality"]


class ReviewFinding(BaseModel):
    """A single actionable code review finding returned by an LLM chain."""

    severity: Severity = Field(..., description="Impact level of the finding.")
    title: str = Field(..., description="Short summary of the issue.")
    file: str = Field(..., description="Repository-relative file path for the issue.")
    line: int = Field(..., ge=1, description="1-based line number where the issue appears.")
    description: str = Field(..., description="Why this issue matters in the current code.")
    suggestion: str = Field(..., description="Concrete fix or improvement for the issue.")


class ReviewResult(BaseModel):
    """Structured output from a review chain for one review category."""

    category: ReviewCategory = Field(..., description="The review lens applied to these findings.")
    findings: list[ReviewFinding] = Field(
        default_factory=list,
        description="Actionable findings discovered in the provided files.",
    )
