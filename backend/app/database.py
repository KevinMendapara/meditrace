"""SQLAlchemy engine and session management (SQLite + PostgreSQL compatible)."""

from __future__ import annotations

from collections.abc import Generator

from sqlalchemy import create_engine, event
from sqlalchemy.engine import make_url
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker
from sqlalchemy.pool import NullPool

from app.config import DATABASE_URL

IS_SQLITE = DATABASE_URL.startswith("sqlite")
DB_URL = make_url(DATABASE_URL)
IS_TRANSACTION_POOLER = not IS_SQLITE and DB_URL.port == 6543

connect_args = {"check_same_thread": False} if IS_SQLITE else ({"prepare_threshold": None} if IS_TRANSACTION_POOLER and DB_URL.drivername == "postgresql+psycopg" else {})

engine_options = {"connect_args": connect_args, "pool_pre_ping": True, "future": True}
if IS_TRANSACTION_POOLER:
    # Vercel/serverless requests connect through Supavisor transaction mode.
    # Don't hold a server connection across invocations or use session-bound prepares.
    engine_options["poolclass"] = NullPool
else:
    engine_options.update({
        "pool_size": 5 if IS_SQLITE else 1,
        "max_overflow": 10 if IS_SQLITE else 0,
        "pool_recycle": -1 if IS_SQLITE else 1800,
    })
engine = create_engine(DATABASE_URL, **engine_options)

if IS_SQLITE:
    @event.listens_for(engine, "connect")
    def _set_sqlite_pragmas(dbapi_connection, _connection_record):
        cursor = dbapi_connection.cursor()
        cursor.execute("PRAGMA foreign_keys=ON;")
        cursor.execute("PRAGMA journal_mode=WAL;")
        cursor.execute("PRAGMA busy_timeout=5000;")
        cursor.close()

SessionLocal = sessionmaker(bind=engine, autocommit=False, autoflush=False, expire_on_commit=False, future=True)


class Base(DeclarativeBase):
    """Base declarative class for all MediTrace ORM models."""


def get_db() -> Generator[Session, None, None]:
    """FastAPI dependency yielding a scoped DB session."""
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
