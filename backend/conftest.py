"""Shared pytest configuration for isolated application tests."""

import database
import pytest
from database import Base, SessionLocal, get_db
from main import app


@pytest.fixture(autouse=True)
def isolate_request_database(monkeypatch):
    """Keep the live middleware stack while isolating database and limiter state."""
    monkeypatch.setenv("VSS_BACKEND_TOKEN", "test-backend-token")
    app.middleware_stack = None

    with database.engine.begin() as connection:
        for table in reversed(Base.metadata.sorted_tables):
            connection.execute(table.delete())

    async def get_test_db():
        db = SessionLocal()
        try:
            yield db
        finally:
            db.close()

    monkeypatch.setitem(app.dependency_overrides, get_db, get_test_db)
