"""Central Auth database engine and session factory."""

from pathlib import Path
from typing import AsyncGenerator

from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine

from app.auth.models import AuthBase
from app.config import get_settings

settings = get_settings()


def _resolve_auth_db_url() -> str:
    if settings.is_postgres and settings.auth_database_url.startswith("sqlite"):
        return settings.database_url
    if settings.auth_database_url.startswith("sqlite"):
        Path("./data").mkdir(parents=True, exist_ok=True)
    return settings.auth_database_url


_auth_url = _resolve_auth_db_url()
_engine_kwargs: dict = {"echo": False, "future": True}
if _auth_url.startswith("postgresql"):
    _engine_kwargs["pool_pre_ping"] = True

auth_engine = create_async_engine(_auth_url, **_engine_kwargs)
AuthSessionLocal = async_sessionmaker(auth_engine, class_=AsyncSession, expire_on_commit=False)


async def init_auth_db() -> None:
    """Create central auth tables (in 'auth' schema on Postgres or auth_master.db on SQLite)."""
    async with auth_engine.begin() as conn:
        if _auth_url.startswith("postgresql"):
            await conn.execute(text("CREATE SCHEMA IF NOT EXISTS auth"))
            await conn.execute(text("SET search_path TO auth"))
        await conn.run_sync(AuthBase.metadata.create_all)


async def get_auth_db() -> AsyncGenerator[AsyncSession, None]:
    """Yield an async session for the central auth database."""
    async with AuthSessionLocal() as session:
        if _auth_url.startswith("postgresql"):
            await session.execute(text("SET LOCAL search_path TO auth"))
        yield session
