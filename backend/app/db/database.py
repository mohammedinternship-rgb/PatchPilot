"""Async SQLAlchemy engine, session factory, and LangGraph checkpointer setup."""

from contextlib import asynccontextmanager
from typing import AsyncGenerator

from langgraph.checkpoint.memory import MemorySaver
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine

from app.config import get_settings
from app.db.models import Base

settings = get_settings()

engine_kwargs: dict = {"echo": False, "future": True}
if settings.is_postgres:
    engine_kwargs["pool_pre_ping"] = True
    engine_kwargs["pool_size"] = 5
    engine_kwargs["max_overflow"] = 10

engine = create_async_engine(settings.database_url, **engine_kwargs)
AsyncSessionLocal = async_sessionmaker(engine, class_=AsyncSession, expire_on_commit=False)


async def init_db() -> None:
    """Create database tables if they do not exist."""
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)


async def get_db() -> AsyncGenerator[AsyncSession, None]:
    """FastAPI dependency yielding an async database session."""
    async with AsyncSessionLocal() as session:
        yield session


@asynccontextmanager
async def get_checkpointer():
    """Yield AsyncPostgresSaver when configured with Postgres, else MemorySaver.

    Using MemorySaver for local SQLite/test runs keeps zero-config setup friction-free
    while production Neon/Supabase Postgres uses durable AsyncPostgresSaver checkpointing.
    """
    if settings.is_postgres:
        from langgraph.checkpoint.postgres.aio import AsyncPostgresSaver

        async with AsyncPostgresSaver.from_conn_string(settings.sync_postgres_dsn) as saver:
            await saver.setup()
            yield saver
    else:
        yield _IN_MEMORY_SAVER


_IN_MEMORY_SAVER = MemorySaver()
