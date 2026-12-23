from contextlib import contextmanager
from pathlib import Path
import threading
from typing import Generator

from sqlalchemy import create_engine, event
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker

from app.core.config import get_settings


class Base(DeclarativeBase):
    pass


_sqlite_write_lock = threading.RLock()


def _build_engine():
    settings = get_settings()
    url = settings.database_url
    connect_args = {}
    engine_kwargs: dict = {"pool_pre_ping": True}

    if url.startswith("sqlite"):
        if url.startswith("sqlite:///./"):
            db_path = Path(url.removeprefix("sqlite:///./"))
            db_path.parent.mkdir(parents=True, exist_ok=True)
        connect_args = {"check_same_thread": False}
        engine_kwargs.pop("pool_pre_ping", None)

    eng = create_engine(url, connect_args=connect_args, **engine_kwargs)

    if url.startswith("sqlite"):
        @event.listens_for(eng, "connect")
        def _set_sqlite_pragma(dbapi_connection, _connection_record):
            cursor = dbapi_connection.cursor()
            cursor.execute("PRAGMA foreign_keys=ON")
            cursor.close()

    return eng


engine = _build_engine()
SessionLocal = sessionmaker(bind=engine, autocommit=False, autoflush=False, class_=Session)


@contextmanager
def transaction_lock(db: Session):
    """Serialize write transactions on SQLite; MySQL/Postgres use row-level FOR UPDATE."""
    if db.bind is not None and db.bind.dialect.name == "sqlite":
        with _sqlite_write_lock:
            yield
    else:
        yield


def with_row_lock(stmt, db: Session):
    """Apply FOR UPDATE on databases that support row-level locking."""
    if db.bind is not None and db.bind.dialect.name != "sqlite":
        return stmt.with_for_update()
    return stmt


def get_db() -> Generator[Session, None, None]:
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
