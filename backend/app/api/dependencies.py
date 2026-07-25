"""Shared API dependencies."""

from __future__ import annotations

from fastapi import Depends, Header

from app.core.exceptions import AuthenticationError
from app.core.security import decode_access_token
from app.services.database import DatabaseService

_database: DatabaseService | None = None


def get_database() -> DatabaseService:
    """Return a lazily-created database service."""

    global _database
    if _database is None:
        _database = DatabaseService()
    return _database


async def get_current_user(
    authorization: str | None = Header(default=None),
    database: DatabaseService = Depends(get_database),
) -> dict[str, object]:
    """Resolve the current user from a bearer token."""

    if not authorization or not authorization.lower().startswith("bearer "):
        raise AuthenticationError("Missing bearer token.")

    subject = decode_access_token(authorization.split(" ", 1)[1].strip())
    user = await database.get_user_by_id(subject.user_id)
    if user is None:
        raise AuthenticationError("User no longer exists.")
    return user


async def get_optional_current_user(
    authorization: str | None = Header(default=None),
    database: DatabaseService = Depends(get_database),
) -> dict[str, object] | None:
    """Resolve a user when a valid bearer token is present."""

    if not authorization:
        return None
    return await get_current_user(authorization=authorization, database=database)
