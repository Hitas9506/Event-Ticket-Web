from collections import defaultdict, deque
import logging
import threading
import time
import uuid

from fastapi.responses import JSONResponse
from starlette.middleware.base import BaseHTTPMiddleware
from starlette.requests import Request

from app.core.config import get_settings

logger = logging.getLogger("eventbooking.api")

_rate_lock = threading.Lock()
_rate_buckets: dict[str, deque[float]] = defaultdict(deque)


def reset_rate_limiter() -> None:
    with _rate_lock:
        _rate_buckets.clear()


class RequestIDMiddleware(BaseHTTPMiddleware):
    async def dispatch(self, request: Request, call_next):
        request_id = request.headers.get("X-Request-ID") or str(uuid.uuid4())
        start = time.perf_counter()

        if request.method == "POST" and request.url.path in ("/api/auth/login", "/api/auth/register"):
            limit = get_settings().rate_limit_auth_per_minute
            client_ip = request.client.host if request.client else "unknown"
            key = f"{client_ip}:{request.url.path}"
            now = time.monotonic()
            with _rate_lock:
                bucket = _rate_buckets[key]
                while bucket and now - bucket[0] > 60.0:
                    bucket.popleft()
                if len(bucket) >= limit:
                    return JSONResponse(
                        status_code=429,
                        content={"detail": "Quá nhiều yêu cầu xác thực, vui lòng thử lại sau ít phút"},
                        headers={"X-Request-ID": request_id},
                    )
                bucket.append(now)

        response = await call_next(request)
        duration_ms = (time.perf_counter() - start) * 1000
        logger.info("[%s] %s %s -> %s (%.0fms)", request_id, request.method, request.url.path, response.status_code, duration_ms)
        response.headers["X-Request-ID"] = request_id
        return response
