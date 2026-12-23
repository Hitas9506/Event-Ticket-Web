import asyncio
from contextlib import asynccontextmanager, suppress
import logging

from fastapi import FastAPI, HTTPException, status
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import text

from app.core.config import get_settings
from app.core.database import Base, SessionLocal, engine
from app.core.middleware import RequestIDMiddleware
from app.modules.auth.router import router as auth_router
from app.modules.bookings.router import router as bookings_router
from app.modules.bookings.service import expire_stale_bookings
from app.modules.coupons.router import router as coupons_router
from app.modules.events.router import router as events_router
from app.modules.payments.router import router as payments_router
from app.modules.venues.router import router as venues_router
from app.seed import seed_if_empty

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s %(message)s")


async def _expire_loop() -> None:
    while True:
        await asyncio.sleep(30)
        try:
            with SessionLocal() as db:
                expire_stale_bookings(db)
        except Exception:
            logging.getLogger(__name__).exception("Failed to expire stale bookings")


@asynccontextmanager
async def lifespan(_app: FastAPI):
    cfg = get_settings()
    masked_acc = f"***{cfg.vietqr_account_no[-4:]}" if len(cfg.vietqr_account_no) >= 4 else "***"
    logging.getLogger(__name__).info(
        "Starting EventBooking API env=%s vietqr_bin=%s vietqr_acc=%s expire_min=%s pending_limit=%s",
        cfg.environment,
        cfg.vietqr_bank_bin,
        masked_acc,
        cfg.booking_expire_minutes,
        cfg.max_pending_bookings_per_user,
    )
    Base.metadata.create_all(bind=engine)
    with SessionLocal() as db:
        seed_if_empty(db)
    task = asyncio.create_task(_expire_loop())
    try:
        yield
    finally:
        task.cancel()
        with suppress(asyncio.CancelledError):
            await task


settings = get_settings()
app = FastAPI(title=settings.app_name, lifespan=lifespan)

app.add_middleware(RequestIDMiddleware)
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
    expose_headers=["X-Request-ID"],
)


@app.get("/health")
def health():
    return {"status": "ok"}


@app.get("/health/ready")
def health_ready():
    try:
        with SessionLocal() as db:
            db.execute(text("SELECT 1"))
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Database unavailable",
        ) from exc
    return {"status": "ready"}


app.include_router(auth_router, prefix="/api")
app.include_router(venues_router, prefix="/api")
app.include_router(events_router, prefix="/api")
app.include_router(coupons_router, prefix="/api")
app.include_router(bookings_router, prefix="/api")
app.include_router(payments_router, prefix="/api")
