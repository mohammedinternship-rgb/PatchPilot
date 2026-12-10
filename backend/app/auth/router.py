"""Authentication & Email OTP FastAPI router for PatchPilot."""

import secrets
import uuid
from datetime import datetime, timedelta, timezone
from typing import Any

from fastapi import APIRouter, Depends, HTTPException, Response
from pydantic import BaseModel, Field
from sqlalchemy import desc, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.auth.db import get_auth_db
from app.auth.models import OtpCode, User
from app.auth.security import (
    AUTH_COOKIE_NAME,
    create_access_token,
    get_current_user,
    hash_otp,
    verify_otp_hash,
)
from app.config import get_settings
from app.db.tenant_manager import provision_tenant
from app.services.email_service import send_otp_email

router = APIRouter(prefix="/api/auth", tags=["Auth"])
settings = get_settings()

OTP_EXPIRY_MINUTES = 5
OTP_COOLDOWN_SECONDS = 60
OTP_MAX_ATTEMPTS = 5


class RequestOtpPayload(BaseModel):
    email: str = Field(..., min_length=3, max_length=320)
    full_name: str = Field(default="", max_length=200)


class VerifyOtpPayload(BaseModel):
    email: str = Field(..., min_length=3, max_length=320)
    otp: str = Field(..., min_length=6, max_length=6)
    full_name: str = Field(default="", max_length=200)


def _normalize_email(email: str) -> str:
    cleaned = email.strip().lower()
    if "@" not in cleaned or "." not in cleaned.split("@")[-1]:
        raise HTTPException(status_code=422, detail="Please enter a valid email address.")
    return cleaned


def _ensure_utc(dt: datetime) -> datetime:
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt


def _serialize_user(user: User) -> dict[str, Any]:
    return {
        "id": user.id,
        "email": user.email,
        "full_name": user.full_name,
        "tenant_db_key": user.tenant_db_key,
        "is_verified": user.is_verified,
        "created_at": user.created_at.isoformat() if user.created_at else None,
        "last_login_at": user.last_login_at.isoformat() if user.last_login_at else None,
    }


@router.post("/request-otp")
async def request_otp(
    body: RequestOtpPayload,
    auth_db: AsyncSession = Depends(get_auth_db),
) -> dict[str, Any]:
    email = _normalize_email(body.email)
    now = datetime.now(timezone.utc)

    # Enforce 60-second resend cooldown per email
    stmt = (
        select(OtpCode)
        .where(OtpCode.email == email)
        .order_by(desc(OtpCode.created_at))
        .limit(1)
    )
    latest = (await auth_db.execute(stmt)).scalar_one_or_none()
    if latest is not None:
        elapsed = (now - _ensure_utc(latest.created_at)).total_seconds()
        if elapsed < OTP_COOLDOWN_SECONDS:
            retry_after = int(OTP_COOLDOWN_SECONDS - elapsed) + 1
            raise HTTPException(
                status_code=429,
                detail=f"Please wait {retry_after}s before requesting another code.",
            )

    otp = f"{secrets.randbelow(1_000_000):06d}"
    otp_record = OtpCode(
        email=email,
        otp_hash=hash_otp(email, otp),
        expires_at=now + timedelta(minutes=OTP_EXPIRY_MINUTES),
        attempts=0,
        used=False,
    )
    auth_db.add(otp_record)
    await auth_db.commit()

    driver = await send_otp_email(to_email=email, otp=otp, full_name=body.full_name.strip())
    resp: dict[str, Any] = {
        "ok": True,
        "email": email,
        "cooldown_seconds": OTP_COOLDOWN_SECONDS,
        "expires_in_seconds": OTP_EXPIRY_MINUTES * 60,
        "email_driver": driver,
    }
    if driver == "in_app":
        resp["demo_otp"] = otp
    return resp


@router.post("/verify-otp")
async def verify_otp(
    body: VerifyOtpPayload,
    response: Response,
    auth_db: AsyncSession = Depends(get_auth_db),
) -> dict[str, Any]:
    email = _normalize_email(body.email)
    otp_code = body.otp.strip()
    now = datetime.now(timezone.utc)

    stmt = (
        select(OtpCode)
        .where(OtpCode.email == email, OtpCode.used.is_(False))
        .order_by(desc(OtpCode.created_at))
        .limit(1)
    )
    record = (await auth_db.execute(stmt)).scalar_one_or_none()
    if record is None:
        raise HTTPException(status_code=400, detail="No active verification code found. Request a new one.")

    if now > _ensure_utc(record.expires_at):
        record.used = True
        await auth_db.commit()
        raise HTTPException(status_code=400, detail="Verification code expired. Please request a new one.")

    if record.attempts >= OTP_MAX_ATTEMPTS:
        record.used = True
        await auth_db.commit()
        raise HTTPException(status_code=429, detail="Maximum verification attempts exceeded. Request a new code.")

    if not verify_otp_hash(email, otp_code, record.otp_hash):
        record.attempts += 1
        await auth_db.commit()
        remaining = max(0, OTP_MAX_ATTEMPTS - record.attempts)
        raise HTTPException(
            status_code=400,
            detail=f"Invalid verification code. {remaining} attempts remaining.",
        )

    record.used = True

    user_stmt = select(User).where(User.email == email)
    user = (await auth_db.execute(user_stmt)).scalar_one_or_none()
    if user is None:
        short_id = uuid.uuid4().hex[:12]
        user = User(
            id=uuid.uuid4().hex,
            email=email,
            full_name=body.full_name.strip() or email.split("@")[0],
            tenant_db_key=f"tenant_{short_id}",
            is_verified=True,
            created_at=now,
            last_login_at=now,
        )
        auth_db.add(user)
    else:
        user.is_verified = True
        user.last_login_at = now
        if body.full_name.strip() and not user.full_name:
            user.full_name = body.full_name.strip()

    await auth_db.commit()
    await auth_db.refresh(user)

    # Provision user's isolated database / Postgres schema
    await provision_tenant(user.tenant_db_key)

    token = create_access_token(user)
    is_prod = settings.environment == "production"
    response.set_cookie(
        key=AUTH_COOKIE_NAME,
        value=token,
        httponly=True,
        samesite="none" if is_prod else "lax",
        secure=is_prod,
        max_age=settings.jwt_expire_days * 24 * 60 * 60,
        path="/",
    )

    return {
        "ok": True,
        "access_token": token,
        "token_type": "bearer",
        "user": _serialize_user(user),
    }


@router.get("/me")
async def auth_me(current_user: User = Depends(get_current_user)) -> dict[str, Any]:
    return {"user": _serialize_user(current_user)}


@router.post("/logout")
async def auth_logout(response: Response) -> dict[str, bool]:
    response.delete_cookie(key=AUTH_COOKIE_NAME, path="/")
    return {"ok": True}
