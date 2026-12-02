import shutil

import database
import main
from config import settings
from fastapi.testclient import TestClient

AUTH_HEADERS = {"X-VSS-Backend-Token": "test-backend-token"}


def test_detailed_health_reports_available_dependencies_and_resources(monkeypatch, tmp_path):
    monkeypatch.setattr(database, "check_database_integrity", lambda: (True, []))
    monkeypatch.setattr(shutil, "which", lambda binary: f"/usr/bin/{binary}")
    monkeypatch.setattr(
        "psutil.disk_usage",
        lambda _path: type("Disk", (), {"free": 2 * 1024**3})(),
    )
    monkeypatch.setattr(
        "psutil.virtual_memory",
        lambda: type("Memory", (), {"available": 3 * 1024**3, "percent": 42.5})(),
    )
    monkeypatch.setattr(settings, "download_dir", str(tmp_path))

    response = TestClient(main.app).get("/api/health/detailed", headers=AUTH_HEADERS)

    assert response.status_code == 200
    data = response.json()
    assert data["status"] == "healthy"
    assert data["checks"]["ffmpeg"] == {
        "status": "available",
        "ffmpeg": "available",
        "ffprobe": "available",
    }
    assert data["checks"]["disk_space"] == {"status": "ok", "free_gb": 2.0}
    assert data["checks"]["memory"]["status"] == "ok"
    assert data["checks"]["memory"]["percent_used"] == 42.5


def test_detailed_health_degrades_for_integrity_missing_tools_and_low_disk(monkeypatch):
    monkeypatch.setattr(
        database,
        "check_database_integrity",
        lambda: (False, ["integrity issue"]),
    )
    monkeypatch.setattr(shutil, "which", lambda _binary: None)
    monkeypatch.setattr(
        "psutil.disk_usage",
        lambda _path: type("Disk", (), {"free": 0.5 * 1024**3})(),
    )
    monkeypatch.setattr(
        "psutil.virtual_memory",
        lambda: type("Memory", (), {"available": 2 * 1024**3, "percent": 80})(),
    )

    data = TestClient(main.app).get("/api/health/detailed", headers=AUTH_HEADERS).json()

    assert data["status"] == "degraded"
    assert data["checks"]["database"]["status"] == "unhealthy"
    assert data["checks"]["ffmpeg"]["status"] == "missing"
    assert data["checks"]["ffmpeg"]["ffprobe"] == "missing"
    assert data["checks"]["disk_space"]["status"] == "low"


def test_detailed_health_survives_database_and_resource_probe_errors(monkeypatch):
    def database_failure():
        raise RuntimeError("db offline")

    def resource_failure(_path=None):
        raise OSError("probe unavailable")

    monkeypatch.setattr(database, "check_database_integrity", database_failure)
    monkeypatch.setattr(shutil, "which", lambda _binary: None)
    monkeypatch.setattr("psutil.disk_usage", resource_failure)
    monkeypatch.setattr("psutil.virtual_memory", resource_failure)

    data = TestClient(main.app).get("/api/health/detailed", headers=AUTH_HEADERS).json()

    assert data["status"] == "degraded"
    assert data["checks"]["database"]["error"] == "db offline"
    assert data["checks"]["disk_space"] == {"status": "unknown"}
    assert data["checks"]["memory"] == {"status": "unknown"}


def test_health_endpoint_is_excluded_from_rate_limiting():
    response = TestClient(main.app).get("/api/health")
    assert response.json() == {"status": "ok"}
    assert "x-ratelimit-limit" not in response.headers
    assert response.headers["x-correlation-id"]


def test_root_serves_built_frontend_or_api_status():
    response = TestClient(main.app).get("/", headers=AUTH_HEADERS)
    assert response.status_code == 200
    assert "text/html" in response.headers.get("content-type", "")
