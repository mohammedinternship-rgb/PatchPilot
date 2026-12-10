"""Per-user isolated database & schema manager (Postgres schemas + SQLite per-user files)."""

import re
from contextlib import asynccontextmanager
from pathlib import Path
from typing import AsyncGenerator

from fastapi import Depends
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncEngine, AsyncSession, async_sessionmaker, create_async_engine

from app.auth.models import User
from app.auth.security import get_current_user
from app.config import get_settings
from app.db.database import engine as shared_pg_engine
from app.db.models import Base

settings = get_settings()

_VALID_TENANT_RE = re.compile(r"^tenant_[a-zA-Z0-9_]{4,48}$")
_sqlite_engines: dict[str, AsyncEngine] = {}
_sqlite_sessionmakers: dict[str, async_sessionmaker[AsyncSession]] = {}
_provisioned_tenants: set[str] = set()
_SharedPgSessionLocal = async_sessionmaker(
    shared_pg_engine, class_=AsyncSession, expire_on_commit=False
)


def validate_tenant_key(tenant_db_key: str) -> str:
    """Validate tenant_db_key to prevent SQL injection or path traversal."""
    if not _VALID_TENANT_RE.match(tenant_db_key):
        raise ValueError(f"Invalid tenant_db_key: {tenant_db_key}")
    return tenant_db_key


def _get_sqlite_sessionmaker(tenant_db_key: str) -> async_sessionmaker[AsyncSession]:
    key = validate_tenant_key(tenant_db_key)
    if key not in _sqlite_sessionmakers:
        tenant_dir = Path(settings.tenant_sqlite_dir)
        tenant_dir.mkdir(parents=True, exist_ok=True)
        db_path = tenant_dir / f"user_{key.removeprefix('tenant_')}.db"
        engine = create_async_engine(
            f"sqlite+aiosqlite:///{db_path.as_posix()}",
            echo=False,
            future=True,
        )
        _sqlite_engines[key] = engine
        _sqlite_sessionmakers[key] = async_sessionmaker(
            engine, class_=AsyncSession, expire_on_commit=False
        )
    return _sqlite_sessionmakers[key]


async def provision_tenant(tenant_db_key: str) -> None:
    """Provision an isolated Postgres schema or SQLite database file for a user (cached per process)."""
    key = validate_tenant_key(tenant_db_key)
    if key in _provisioned_tenants:
        return

    if settings.is_postgres:
        async with shared_pg_engine.begin() as conn:
            await conn.execute(text(f"CREATE SCHEMA IF NOT EXISTS {key}"))
            await conn.execute(text(f"SET LOCAL search_path TO {key}"))
            await conn.run_sync(Base.metadata.create_all)
    else:
        _get_sqlite_sessionmaker(key)
        engine = _sqlite_engines[key]
        async with engine.begin() as conn:
            await conn.run_sync(Base.metadata.create_all)

    _provisioned_tenants.add(key)


@asynccontextmanager
async def open_tenant_session(tenant_db_key: str) -> AsyncGenerator[AsyncSession, None]:
    """Open an AsyncSession strictly scoped to the given tenant's schema or SQLite DB."""
    key = validate_tenant_key(tenant_db_key)
    await provision_tenant(key)

    if settings.is_postgres:
        async with _SharedPgSessionLocal() as session:
            await session.execute(text(f"SET LOCAL search_path TO {key}"))
            yield session
    else:
        maker = _get_sqlite_sessionmaker(key)
        async with maker() as session:
            yield session


async def get_tenant_db(
    current_user: User = Depends(get_current_user),
) -> AsyncGenerator[AsyncSession, None]:
    """FastAPI dependency returning a DB session isolated to the authenticated user."""
    async with open_tenant_session(current_user.tenant_db_key) as session:
        yield session
