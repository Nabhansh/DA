"""Shared pytest configuration and sandbox async ASGI compatibility."""

import fastapi.dependencies.utils
import fastapi.routing
import pytest
import starlette.responses
from database import SessionLocal, get_db
from main import app


@pytest.fixture(autouse=True)
def use_asyncio_thread_runner(monkeypatch):
    """Run integration routes without the sandbox's stalled AnyIO worker runner.

    The installed AnyIO 4.16.0 worker path hangs for a minimal FastAPI app. These
    adapters keep the ASGI/router/dependency path under test while executing small
    synchronous route and response iterators inline. Middleware stays out of the
    transport tests because Starlette 1.10 BaseHTTPMiddleware also stalls here.
    """

    async def run_sync(func, *args, **kwargs):
        return func(*args, **kwargs)

    monkeypatch.setattr(fastapi.routing, "run_in_threadpool", run_sync)
    monkeypatch.setattr(fastapi.dependencies.utils, "run_in_threadpool", run_sync)

    async def iterate_inline(iterator):
        for item in iterator:
            yield item

    monkeypatch.setattr(starlette.responses, "iterate_in_threadpool", iterate_inline)
    monkeypatch.setattr(app, "user_middleware", [])
    monkeypatch.setattr(app, "middleware_stack", None)

    async def get_test_db():
        db = SessionLocal()
        try:
            yield db
        finally:
            db.close()

    monkeypatch.setitem(app.dependency_overrides, get_db, get_test_db)
