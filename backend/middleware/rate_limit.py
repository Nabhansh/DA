"""Rate limiting middleware with configurable limits."""

import time
from collections import defaultdict
from collections.abc import Callable
from dataclasses import dataclass

from config import get_logger
from fastapi import Request, Response
from starlette.middleware.base import BaseHTTPMiddleware

logger = get_logger(__name__)


@dataclass
class RateLimitConfig:
    """Configuration for a rate limit rule."""

    requests: int
    window_seconds: int
    scope: str = "global"  # global, per_ip, per_user


class RateLimitMiddleware(BaseHTTPMiddleware):
    """Simple in-memory rate limiting middleware."""

    def __init__(
        self,
        app,
        default_limit: RateLimitConfig | None = None,
        endpoint_limits: dict[str, RateLimitConfig] | None = None,
        excluded_paths: set[str] | None = None,
    ):
        super().__init__(app)
        self.default_limit = default_limit or RateLimitConfig(requests=100, window_seconds=60)
        self.endpoint_limits = endpoint_limits or {}
        self.excluded_paths = excluded_paths or {"/api/health", "/docs", "/openapi.json", "/redoc"}

        # In-memory storage: {key: [(timestamp, count), ...]}
        self._storage: dict[str, list[tuple[float, int]]] = defaultdict(list)

    def _get_client_key(self, request: Request, scope: str) -> str:
        """Get the rate limit key based on scope."""
        if scope == "per_ip":
            return f"ip:{request.client.host if request.client else 'unknown'}"
        elif scope == "per_user":
            # In a real app, this would use authenticated user ID
            return f"ip:{request.client.host if request.client else 'unknown'}"
        return "global"

    def _get_limit(self, path: str) -> RateLimitConfig:
        """Get the rate limit config for a path."""
        for endpoint, limit in self.endpoint_limits.items():
            if path.startswith(endpoint):
                return limit
        return self.default_limit

    def _is_allowed(self, key: str, limit: RateLimitConfig) -> tuple[bool, int, int]:
        """Check allowance; return allowed, remaining requests, and reset seconds."""
        now = time.time()
        window_start = now - limit.window_seconds

        # Clean old entries
        self._storage[key] = [(ts, count) for ts, count in self._storage[key] if ts > window_start]

        # Count current requests in window
        current = sum(count for _, count in self._storage[key])

        if current >= limit.requests:
            # Find oldest entry to calculate reset time
            oldest_ts = min((ts for ts, _ in self._storage[key]), default=now)
            reset_seconds = int(oldest_ts + limit.window_seconds - now) + 1
            return False, 0, reset_seconds

        # Add current request
        self._storage[key].append((now, 1))
        remaining = limit.requests - current - 1
        reset_seconds = limit.window_seconds
        return True, remaining, reset_seconds

    async def dispatch(self, request: Request, call_next: Callable) -> Response:
        # Skip rate limiting for excluded paths
        if request.url.path in self.excluded_paths:
            return await call_next(request)  # type: ignore[no-any-return]

        limit = self._get_limit(request.url.path)
        key = f"{request.url.path}:{self._get_client_key(request, limit.scope)}"

        allowed, remaining, reset_seconds = self._is_allowed(key, limit)

        response = await call_next(request)

        # Add rate limit headers
        response.headers["X-RateLimit-Limit"] = str(limit.requests)
        response.headers["X-RateLimit-Remaining"] = str(max(0, remaining))
        response.headers["X-RateLimit-Reset"] = str(reset_seconds)

        if not allowed:
            from errors import ProblemDetail
            from fastapi.responses import JSONResponse

            logger.warning(
                "Rate limit exceeded",
                path=request.url.path,
                client=request.client.host if request.client else None,
                limit=limit.requests,
                window=limit.window_seconds,
            )
            return JSONResponse(
                status_code=429,
                content=ProblemDetail(
                    type="https://video-search-studio.dev/errors/429",
                    title="Too Many Requests",
                    status=429,
                    detail=f"Rate limit exceeded. Try again in {reset_seconds} seconds.",
                    instance=str(request.url),
                    extra={
                        "retry_after": reset_seconds,
                        "limit": limit.requests,
                        "window": limit.window_seconds,
                    },
                ).model_dump(exclude_none=True),
                headers={
                    "Retry-After": str(reset_seconds),
                    "X-RateLimit-Limit": str(limit.requests),
                    "X-RateLimit-Remaining": "0",
                    "X-RateLimit-Reset": str(reset_seconds),
                },
            )

        return response  # type: ignore[no-any-return]


def create_rate_limiter(
    default_requests: int = 100,
    default_window: int = 60,
    endpoint_config: dict[str, dict] | None = None,
):
    """Factory function to create rate limiter with common config.

    Returns a callable that can be used as middleware factory for FastAPI.
    """
    default_limit = RateLimitConfig(requests=default_requests, window_seconds=default_window)
    endpoint_limits = {}
    if endpoint_config:
        for path, config in endpoint_config.items():
            endpoint_limits[path] = RateLimitConfig(
                requests=config.get("requests", default_requests),
                window_seconds=config.get("window", default_window),
                scope=config.get("scope", "per_ip"),
            )

    def middleware_factory(app):
        return RateLimitMiddleware(
            app, default_limit=default_limit, endpoint_limits=endpoint_limits
        )

    return middleware_factory
