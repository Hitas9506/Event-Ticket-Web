from contextlib import contextmanager
from pathlib import Path
import random
import threading
import time
from typing import Callable, Generator, TypeVar

from sqlalchemy import create_engine, event
from sqlalchemy.exc import OperationalError
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker

from app.core.config import get_settings


class Base(DeclarativeBase):
    pass


_sqlite_write_lock = threading.RLock()
T = TypeVar("T")


def _build_engine():
    settings = get_settings()
    url = settings.resolved_database_url
    url_str = str(url)
    connect_args = {}
    engine_kwargs: dict = {"pool_pre_ping": True}

    if url_str.startswith("sqlite"):
        if url_str.startswith("sqlite:///./"):
            db_path = Path(url_str.removeprefix("sqlite:///./"))
            db_path.parent.mkdir(parents=True, exist_ok=True)
        connect_args = {"check_same_thread": False}
        engine_kwargs.pop("pool_pre_ping", None)

    eng = create_engine(url, connect_args=connect_args, **engine_kwargs)

    if url_str.startswith("sqlite"):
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


def run_with_deadlock_retry(db: Session, fn: Callable[[], T], max_retries: int = 3) -> T:
    """Retry transient MySQL deadlock/lock-wait or SQLite locked errors."""
    for attempt in range(max_retries):
        try:
            return fn()
        except OperationalError as exc:
            db.rollback()
            msg = str(exc.orig).lower() if exc.orig else str(exc).lower()
            is_retryable = (
                "deadlock" in msg
                or "1213" in msg
                or "1205" in msg
                or "lock wait timeout" in msg
                or "database is locked" in msg
            )
            if not is_retryable or attempt == max_retries - 1:
                raise
            time.sleep(0.02 * (attempt + 1) + random.uniform(0, 0.02))
    return fn()


def get_db() -> Generator[Session, None, None]:
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
