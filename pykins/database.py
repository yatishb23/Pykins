"""Async SQLAlchemy database setup."""

from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine
from sqlalchemy.orm import DeclarativeBase

from pykins.config import settings

engine = create_async_engine(
    settings.DATABASE_URL,
    echo=settings.DEBUG,
    future=True,
)

async_session = async_sessionmaker(
    engine,
    class_=AsyncSession,
    expire_on_commit=False,
)


class Base(DeclarativeBase):
    """Base class for all ORM models."""
    pass


async def get_db():
    """FastAPI dependency that yields a database session."""
    async with async_session() as session:
        try:
            yield session
            await session.commit()
        except Exception:
            await session.rollback()
            raise
        finally:
            await session.close()


async def init_db():
    """Create all database tables."""
    from sqlalchemy import text
    async with engine.begin() as conn:
        # Soft migration for Secrets: drop the empty secrets table to apply the user_id constraint
        try:
            await conn.execute(text("DROP TABLE IF EXISTS secrets"))
        except Exception:
            pass
        
        # Soft migration for Builds: add triggered_by_user_id if missing
        try:
            await conn.execute(text("ALTER TABLE builds ADD COLUMN triggered_by_user_id INTEGER REFERENCES users(id)"))
        except Exception:
            pass
            
        # Soft migration for Jobs: add webhook_secret
        try:
            await conn.execute(text("ALTER TABLE jobs ADD COLUMN webhook_secret VARCHAR(255)"))
        except Exception:
            pass

        await conn.run_sync(Base.metadata.create_all)


async def close_db():
    """Dispose the database engine."""
    await engine.dispose()
