"""Small SQLite persistence layer for Sekku."""

from __future__ import annotations

import asyncio
import json
import sqlite3
from pathlib import Path
from typing import Any

from app.core.config import get_settings


class DatabaseService:
    """Owns SQLite schema setup and persistence operations."""

    def __init__(self, path: str | None = None) -> None:
        settings = get_settings()
        self._path = Path(path or settings.database_path)
        if self._path.parent != Path("."):
            self._path.parent.mkdir(parents=True, exist_ok=True)

    async def initialize(self) -> None:
        """Create tables if they do not exist."""

        await asyncio.to_thread(self._initialize_sync)

    async def create_user(self, name: str, email: str, password_hash: str) -> dict[str, Any]:
        """Create a user and return its public profile."""

        return await asyncio.to_thread(self._create_user_sync, name.strip(), email.strip().lower(), password_hash)

    async def get_user_by_email(self, email: str) -> dict[str, Any] | None:
        """Return a user row by email."""

        return await asyncio.to_thread(self._get_user_by_email_sync, email.strip().lower())

    async def get_user_by_id(self, user_id: int) -> dict[str, Any] | None:
        """Return a user row by ID."""

        return await asyncio.to_thread(self._get_user_by_id_sync, user_id)

    async def save_review(
        self,
        user_id: int,
        github_url: str,
        repository: dict[str, Any],
        overall_score: int,
        payload: dict[str, Any],
    ) -> dict[str, Any]:
        """Persist a review result for a user."""

        return await asyncio.to_thread(
            self._save_review_sync,
            user_id,
            github_url,
            json.dumps(repository),
            overall_score,
            json.dumps(payload),
        )

    async def list_reviews_for_user(self, user_id: int, limit: int = 20) -> list[dict[str, Any]]:
        """Return recent review history for a user."""

        return await asyncio.to_thread(self._list_reviews_for_user_sync, user_id, limit)

    def _connect(self) -> sqlite3.Connection:
        connection = sqlite3.connect(self._path)
        connection.row_factory = sqlite3.Row
        return connection

    def _initialize_sync(self) -> None:
        with self._connect() as connection:
            connection.executescript(
                """
                CREATE TABLE IF NOT EXISTS users (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    name TEXT NOT NULL,
                    email TEXT NOT NULL UNIQUE,
                    password_hash TEXT NOT NULL,
                    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
                );

                CREATE TABLE IF NOT EXISTS reviews (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    user_id INTEGER NOT NULL,
                    github_url TEXT NOT NULL,
                    repository_json TEXT NOT NULL,
                    overall_score INTEGER NOT NULL,
                    payload_json TEXT NOT NULL,
                    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
                    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
                );

                CREATE INDEX IF NOT EXISTS idx_reviews_user_created
                    ON reviews(user_id, created_at DESC);
                """
            )

    def _create_user_sync(self, name: str, email: str, password_hash: str) -> dict[str, Any]:
        with self._connect() as connection:
            cursor = connection.execute(
                "INSERT INTO users (name, email, password_hash) VALUES (?, ?, ?)",
                (name, email, password_hash),
            )
            user_id = int(cursor.lastrowid)
            row = connection.execute("SELECT * FROM users WHERE id = ?", (user_id,)).fetchone()
            return self._row_to_user(row)

    def _get_user_by_email_sync(self, email: str) -> dict[str, Any] | None:
        with self._connect() as connection:
            row = connection.execute("SELECT * FROM users WHERE email = ?", (email,)).fetchone()
            return self._row_to_user(row) if row else None

    def _get_user_by_id_sync(self, user_id: int) -> dict[str, Any] | None:
        with self._connect() as connection:
            row = connection.execute("SELECT * FROM users WHERE id = ?", (user_id,)).fetchone()
            return self._row_to_user(row) if row else None

    def _save_review_sync(
        self,
        user_id: int,
        github_url: str,
        repository_json: str,
        overall_score: int,
        payload_json: str,
    ) -> dict[str, Any]:
        with self._connect() as connection:
            cursor = connection.execute(
                """
                INSERT INTO reviews (user_id, github_url, repository_json, overall_score, payload_json)
                VALUES (?, ?, ?, ?, ?)
                """,
                (user_id, github_url, repository_json, overall_score, payload_json),
            )
            review_id = int(cursor.lastrowid)
            row = connection.execute("SELECT * FROM reviews WHERE id = ?", (review_id,)).fetchone()
            return self._row_to_review(row)

    def _list_reviews_for_user_sync(self, user_id: int, limit: int) -> list[dict[str, Any]]:
        with self._connect() as connection:
            rows = connection.execute(
                """
                SELECT * FROM reviews
                WHERE user_id = ?
                ORDER BY created_at DESC, id DESC
                LIMIT ?
                """,
                (user_id, limit),
            ).fetchall()
            return [self._row_to_review(row) for row in rows]

    def _row_to_user(self, row: sqlite3.Row) -> dict[str, Any]:
        return {
            "id": int(row["id"]),
            "name": str(row["name"]),
            "email": str(row["email"]),
            "password_hash": str(row["password_hash"]),
            "created_at": str(row["created_at"]),
        }

    def _row_to_review(self, row: sqlite3.Row) -> dict[str, Any]:
        return {
            "id": int(row["id"]),
            "user_id": int(row["user_id"]),
            "github_url": str(row["github_url"]),
            "repository": json.loads(str(row["repository_json"])),
            "overall_score": int(row["overall_score"]),
            "payload": json.loads(str(row["payload_json"])),
            "created_at": str(row["created_at"]),
        }
