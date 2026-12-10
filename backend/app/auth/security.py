"""JWT token creation/verification, OTP hashing, and FastAPI auth dependency."""

import hashlib
import hmac
from datetime import datetime, timedelta, timezone
from typing import Any

import jwt
from fastapi import Cookie, Depends, Header, HTTPException
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.auth.db import get_auth_db
from app.auth.models import User
from app.config import get_settings

settings = get_settings()
AUTH_COOKIE_NAME = "patchpilot_token"


def hash_otp(email: str, otp: str) -> str:
    """Hash a 6-digit OTP using HMAC-SHA256 keyed by jwt_secret_key (never plaintext)."""
    normalized = f"{email.strip().lower()}:{otp.strip()}"
    return hmac.new(
        settings.jwt_secret_key.encode("utf-8"),
        normalized.encode("utf-8"),
        hashlib.sha256,
    ).hexdigest()


def verify_otp_hash(email: str, otp: str, expected_hash: str) -> bool:
    """Constant-time verification of an OTP against its stored hash."""
    candidate = hash_otp(email, otp)
    return hmac.compare_digest(candidate, expected_hash)


def create_access_token(user: User) -> str:
    """Create a signed HS256 JWT with 7-day expiry."""
    now = datetime.now(timezone.utc)
    payload: dict[str, Any] = {
        "sub": user.id,
        "email": user.email,
        "tenant_db_key": user.tenant_db_key,
        "iat": int(now.timestamp()),
        "exp": int((now + timedelta(days=settings.jwt_expire_days)).timestamp()),
    }
    return jwt.encode(payload, settings.jwt_secret_key, algorithm=settings.jwt_algorithm)


def decode_access_token(token: str) -> dict[str, Any]:
    """Decode and validate an HS256 JWT."""
    try:
        return jwt.decode(
            token,
            settings.jwt_secret_key,
            algorithms=[settings.jwt_algorithm],
        )
    except jwt.PyJWTError as exc:
        raise HTTPException(status_code=401, detail="Invalid or expired session token") from exc


async def get_current_user(
    patchpilot_token: str | None = Cookie(default=None),
    authorization: str | None = Header(default=None),
    auth_db: AsyncSession = Depends(get_auth_db),
) -> User:
    """Resolve authenticated User from HttpOnly cookie or Bearer Authorization header."""
    token = None
    if authorization and authorization.lower().startswith("bearer "):
        token = authorization[7:].strip()
    if not token:
        token = patchpilot_token

    if not token:
        raise HTTPException(status_code=401, detail="Authentication required")

    payload = decode_access_token(token)
    user_id = payload.get("sub")
    if not user_id:
        raise HTTPException(status_code=401, detail="Invalid token payload")

    stmt = select(User).where(User.id == user_id)
    user = (await auth_db.execute(stmt)).scalar_one_or_none()
    if user is None:
        raise HTTPException(status_code=401, detail="User not found")
    return user
