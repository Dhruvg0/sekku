"""Password hashing and signed token helpers."""

from __future__ import annotations

import base64
import hashlib
import hmac
import json
import os
import time
from dataclasses import dataclass

from app.core.config import get_settings
from app.core.exceptions import AuthenticationError


@dataclass(frozen=True)
class TokenSubject:
    """Authenticated user identity decoded from an access token."""

    user_id: int
    email: str


def hash_password(password: str) -> str:
    """Hash a password with PBKDF2-HMAC-SHA256."""

    salt = os.urandom(16)
    digest = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt, 200_000)
    return f"pbkdf2_sha256$200000${base64.urlsafe_b64encode(salt).decode()}${base64.urlsafe_b64encode(digest).decode()}"


def verify_password(password: str, password_hash: str) -> bool:
    """Return true when a plaintext password matches a stored hash."""

    try:
        algorithm, iterations, salt_b64, digest_b64 = password_hash.split("$", 3)
        if algorithm != "pbkdf2_sha256":
            return False
        salt = base64.urlsafe_b64decode(salt_b64.encode())
        expected = base64.urlsafe_b64decode(digest_b64.encode())
        actual = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt, int(iterations))
        return hmac.compare_digest(actual, expected)
    except Exception:
        return False


def create_access_token(user_id: int, email: str) -> str:
    """Create a compact signed bearer token."""

    settings = get_settings()
    payload = {
        "sub": user_id,
        "email": email,
        "exp": int(time.time()) + settings.auth_token_ttl_seconds,
    }
    body = _b64(json.dumps(payload, separators=(",", ":")).encode("utf-8"))
    signature = _sign(body)
    return f"{body}.{signature}"


def decode_access_token(token: str) -> TokenSubject:
    """Validate a bearer token and return its subject."""

    try:
        body, signature = token.split(".", 1)
    except ValueError as exc:
        raise AuthenticationError("Invalid access token.") from exc

    expected_signature = _sign(body)
    if not hmac.compare_digest(signature, expected_signature):
        raise AuthenticationError("Invalid access token signature.")

    try:
        payload = json.loads(base64.urlsafe_b64decode(_pad(body)).decode("utf-8"))
    except Exception as exc:
        raise AuthenticationError("Invalid access token payload.") from exc

    if int(payload.get("exp", 0)) < int(time.time()):
        raise AuthenticationError("Access token has expired.")

    return TokenSubject(user_id=int(payload["sub"]), email=str(payload["email"]))


def _sign(body: str) -> str:
    settings = get_settings()
    digest = hmac.new(settings.auth_secret_key.encode("utf-8"), body.encode("utf-8"), hashlib.sha256).digest()
    return _b64(digest)


def _b64(value: bytes) -> str:
    return base64.urlsafe_b64encode(value).decode("utf-8").rstrip("=")


def _pad(value: str) -> bytes:
    return (value + "=" * (-len(value) % 4)).encode("utf-8")
