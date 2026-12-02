"""Backend-token authentication for non-public API routes."""

import hmac
import os
from collections.abc import Callable
from typing import cast

from fastapi import Request, Response
from starlette.middleware.base import BaseHTTPMiddleware
from starlette.responses import JSONResponse


class BackendTokenMiddleware(BaseHTTPMiddleware):
    """Require the configured backend token except for health checks and preflights."""

    async def dispatch(self, request: Request, call_next: Callable) -> Response:
        if request.method == "OPTIONS" or (
            request.method == "GET" and request.url.path == "/api/health"
        ):
            return cast(Response, await call_next(request))

        backend_token = os.getenv("VSS_BACKEND_TOKEN")
        if not backend_token:
            return JSONResponse(
                status_code=503,
                content={"detail": "Backend authentication is not configured"},
            )

        provided_token = request.headers.get("X-VSS-Backend-Token")
        if provided_token is None or not hmac.compare_digest(
            provided_token.encode("utf-8"),
            backend_token.encode("utf-8"),
        ):
            return JSONResponse(status_code=401, content={"detail": "Unauthorized"})

        return cast(Response, await call_next(request))
