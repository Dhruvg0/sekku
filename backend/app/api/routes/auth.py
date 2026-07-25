"""Authentication routes for Sekku."""

from __future__ import annotations

import sqlite3

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field, field_validator

from app.api.dependencies import get_current_user, get_database
from app.core.exceptions import AuthenticationError, ConflictError
from app.core.security import create_access_token, hash_password, verify_password
from app.services.database import DatabaseService

router = APIRouter(prefix="/api/v1/auth", tags=["auth"])


class AuthUser(BaseModel):
    """Public user profile."""

    id: int
    name: str
    email: str
    created_at: str


class AuthResponse(BaseModel):
    """Authentication response with token and user profile."""

    access_token: str
    token_type: str = "bearer"
    user: AuthUser


class SignupRequest(BaseModel):
    """Create-account payload."""

    name: str = Field(..., min_length=2, max_length=80)
    email: str = Field(..., min_length=5, max_length=254)
    password: str = Field(..., min_length=8, max_length=128)

    @field_validator("email")
    @classmethod
    def validate_email(cls, value: str) -> str:
        """Normalize and lightly validate an email address."""

        normalized = value.strip().lower()
        if "@" not in normalized or "." not in normalized.rsplit("@", 1)[-1]:
            raise ValueError("Enter a valid email address.")
        return normalized


class LoginRequest(BaseModel):
    """Login payload."""

    email: str = Field(..., min_length=5, max_length=254)
    password: str = Field(..., min_length=1, max_length=128)

    @field_validator("email")
    @classmethod
    def validate_email(cls, value: str) -> str:
        """Normalize and lightly validate an email address."""

        normalized = value.strip().lower()
        if "@" not in normalized:
            raise ValueError("Enter a valid email address.")
        return normalized


@router.post("/signup", response_model=AuthResponse, status_code=status.HTTP_201_CREATED)
async def signup(payload: SignupRequest, database: DatabaseService = Depends(get_database)) -> AuthResponse:
    """Create a user account."""

    try:
        user = await database.create_user(payload.name, payload.email, hash_password(payload.password))
    except sqlite3.IntegrityError as exc:
        raise ConflictError("An account with that email already exists.") from exc

    return _auth_response(user)


@router.post("/login", response_model=AuthResponse, status_code=status.HTTP_200_OK)
async def login(payload: LoginRequest, database: DatabaseService = Depends(get_database)) -> AuthResponse:
    """Authenticate an existing user."""

    user = await database.get_user_by_email(payload.email)
    if user is None or not verify_password(payload.password, str(user["password_hash"])):
        raise AuthenticationError("Email or password is incorrect.")
    return _auth_response(user)


@router.get("/me", response_model=AuthUser, status_code=status.HTTP_200_OK)
async def me(user: dict[str, object] = Depends(get_current_user)) -> AuthUser:
    """Return the current user's profile."""

    return _public_user(user)


def _auth_response(user: dict[str, object]) -> AuthResponse:
    return AuthResponse(
        access_token=create_access_token(int(user["id"]), str(user["email"])),
        user=_public_user(user),
    )


def _public_user(user: dict[str, object]) -> AuthUser:
    return AuthUser(
        id=int(user["id"]),
        name=str(user["name"]),
        email=str(user["email"]),
        created_at=str(user["created_at"]),
    )
