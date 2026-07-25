"""Helpers for identifying reviewable source code files."""

from __future__ import annotations

from pathlib import Path


class LanguageParser:
    """Detects source code languages and minified content patterns."""

    _LANGUAGE_MAP = {
        ".py": "Python",
        ".js": "JavaScript",
        ".ts": "TypeScript",
        ".jsx": "React",
        ".tsx": "React/TypeScript",
    }

    def detect_language(self, filename: str) -> str:
        """Return the language name associated with a file extension."""

        extension = Path(filename).suffix.lower()
        return self._LANGUAGE_MAP.get(extension, "Unknown")

    def is_minified(self, content: str) -> bool:
        """Return ``True`` when a file looks minified based on line length."""

        return any(len(line) > 500 for line in content.splitlines())
