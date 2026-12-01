"""RFC 7807 Problem Details for HTTP APIs."""

from typing import Any

from fastapi import FastAPI, Request, status
from fastapi.responses import JSONResponse
from pydantic import BaseModel


class ProblemDetail(BaseModel):
    """RFC 7807 Problem Details object."""

    type: str = "about:blank"
    title: str
    status: int
    detail: str | None = None
    instance: str | None = None
    extra: dict[str, Any] | None = None


class VideoSearchException(Exception):
    """Base exception for Video Search Studio with RFC 7807 support."""

    def __init__(
        self,
        title: str,
        status: int = status.HTTP_500_INTERNAL_SERVER_ERROR,
        detail: str | None = None,
        extra: dict[str, Any] | None = None,
    ):
        self.title = title
        self.status = status
        self.detail = detail
        self.extra = extra
        super().__init__(detail or title)


class ValidationException(VideoSearchException):
    def __init__(self, detail: str, extra: dict[str, Any] | None = None):
        super().__init__(
            title="Validation Error",
            status=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=detail,
            extra=extra,
        )


class NotFoundException(VideoSearchException):
    def __init__(self, resource: str, identifier: str):
        super().__init__(
            title="Resource Not Found",
            status=status.HTTP_404_NOT_FOUND,
            detail=f"{resource} with identifier '{identifier}' not found",
            extra={"resource": resource, "identifier": identifier},
        )


class ConflictException(VideoSearchException):
    def __init__(self, detail: str, extra: dict[str, Any] | None = None):
        super().__init__(
            title="Conflict",
            status=status.HTTP_409_CONFLICT,
            detail=detail,
            extra=extra,
        )


class ExternalServiceException(VideoSearchException):
    def __init__(self, service: str, detail: str):
        super().__init__(
            title="External Service Error",
            status=status.HTTP_502_BAD_GATEWAY,
            detail=f"{service}: {detail}",
            extra={"service": service},
        )


class ResourceLimitException(VideoSearchException):
    def __init__(self, resource: str, limit: str):
        super().__init__(
            title="Resource Limit Exceeded",
            status=status.HTTP_413_PAYLOAD_TOO_LARGE,
            detail=f"{resource} limit exceeded: {limit}",
            extra={"resource": resource, "limit": limit},
        )


async def video_search_exception_handler(
    request: Request, exc: VideoSearchException
) -> JSONResponse:
    """Handle VideoSearchException and return RFC 7807 response."""
    problem = ProblemDetail(
        type=f"https://video-search-studio.dev/errors/{exc.status}",
        title=exc.title,
        status=exc.status,
        detail=exc.detail,
        instance=str(request.url),
        extra=exc.extra,
    )
    return JSONResponse(
        status_code=exc.status,
        content=problem.model_dump(exclude_none=True),
    )


# Type annotation for Starlette/FastAPI exception handler registration
video_search_exception_handler.__annotations__["exc"] = VideoSearchException  # type: ignore[misc]


async def http_exception_handler(request: Request, exc: Exception) -> JSONResponse:
    """Handle generic HTTP exceptions."""
    from fastapi import HTTPException

    if isinstance(exc, HTTPException):
        problem = ProblemDetail(
            type=f"https://video-search-studio.dev/errors/{exc.status_code}",
            title=exc.detail if isinstance(exc.detail, str) else "HTTP Error",
            status=exc.status_code,
            detail=str(exc.detail) if exc.detail else None,
            instance=str(request.url),
        )
        return JSONResponse(
            status_code=exc.status_code,
            content=problem.model_dump(exclude_none=True),
        )
    raise exc


async def generic_exception_handler(request: Request, exc: Exception) -> JSONResponse:
    """Handle unexpected exceptions."""
    import logging

    logger = logging.getLogger(__name__)
    logger.exception("Unhandled exception", exc_info=exc)

    problem = ProblemDetail(
        type="https://video-search-studio.dev/errors/500",
        title="Internal Server Error",
        status=status.HTTP_500_INTERNAL_SERVER_ERROR,
        detail="An unexpected error occurred",
        instance=str(request.url),
    )
    return JSONResponse(
        status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
        content=problem.model_dump(exclude_none=True),
    )


def register_exception_handlers(app: FastAPI) -> None:
    """Register all exception handlers with the FastAPI app."""
    app.add_exception_handler(VideoSearchException, video_search_exception_handler)  # type: ignore[arg-type]
    app.add_exception_handler(Exception, generic_exception_handler)
