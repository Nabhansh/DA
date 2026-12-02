import logging

import main
import pytest
from config import DEFAULT_CORS_ORIGINS, get_cors_origins
from errors import (
    NotFoundException,
    http_exception_handler,
    register_exception_handlers,
)
from fastapi import FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.testclient import TestClient
from middleware import LoggingMiddleware, RateLimitMiddleware, create_rate_limiter
from middleware.logging import logger as request_logger
from middleware.rate_limit import RateLimitConfig
from middleware.rate_limit import logger as limit_logger


def test_cors_origins_default_to_local_development_origins(monkeypatch):
    monkeypatch.delenv("CORS_ORIGINS", raising=False)

    assert get_cors_origins() == list(DEFAULT_CORS_ORIGINS)


def test_cors_origins_parse_explicit_comma_separated_origins(monkeypatch):
    monkeypatch.setenv(
        "CORS_ORIGINS",
        " https://studio.example.com, https://preview.example.com ",
    )

    assert get_cors_origins() == [
        "https://studio.example.com",
        "https://preview.example.com",
    ]


def test_empty_cors_origins_keep_local_development_origins(monkeypatch):
    monkeypatch.setenv("CORS_ORIGINS", " , ")

    assert get_cors_origins() == list(DEFAULT_CORS_ORIGINS)


def test_cors_origins_reject_wildcard_with_credentialed_cors(monkeypatch):
    monkeypatch.setenv("CORS_ORIGINS", "https://studio.example.com,*")

    with pytest.raises(ValueError, match="explicit origins"):
        get_cors_origins()


def test_configured_cors_origin_is_allowed_for_preflight(monkeypatch):
    monkeypatch.setenv("CORS_ORIGINS", "https://studio.example.com")
    app = FastAPI()
    app.add_middleware(
        CORSMiddleware,
        allow_origins=get_cors_origins(),
        allow_credentials=True,
        allow_methods=["GET"],
        allow_headers=["*"],
    )

    response = TestClient(app).options(
        "/resource",
        headers={
            "Origin": "https://studio.example.com",
            "Access-Control-Request-Method": "GET",
        },
    )

    assert response.status_code == 200
    assert response.headers["access-control-allow-origin"] == "https://studio.example.com"
    assert response.headers["access-control-allow-credentials"] == "true"


def test_production_middleware_is_registered_and_applied():
    client = TestClient(main.app)
    response = client.get(
        "/api/videos/missing",
        headers={
            "Origin": "http://127.0.0.1:5173",
            "X-Correlation-ID": "test-request-1",
            "X-VSS-Backend-Token": "test-backend-token",
        },
    )

    assert response.status_code == 404
    assert response.headers["x-correlation-id"] == "test-request-1"
    assert response.headers["x-ratelimit-limit"] == "50"
    assert response.headers["x-ratelimit-remaining"] == "49"
    assert response.headers["access-control-allow-origin"] == "http://127.0.0.1:5173"
    assert [middleware.cls for middleware in main.app.user_middleware[:2]] == [
        CORSMiddleware,
        LoggingMiddleware,
    ]
    assert main.app.user_middleware[2].cls.__name__ == "middleware_factory"
    assert main.app.user_middleware[3].cls is main.BackendTokenMiddleware


def test_backend_auth_fails_closed_and_allows_only_health_and_options(monkeypatch):
    client = TestClient(main.app)
    monkeypatch.delenv("VSS_BACKEND_TOKEN")

    missing_configuration = client.get("/api/videos/")
    health = client.get("/api/health")
    preflight = client.options(
        "/api/videos/",
        headers={
            "Origin": "http://127.0.0.1:5173",
            "Access-Control-Request-Method": "GET",
        },
    )

    assert missing_configuration.status_code == 503
    assert health.status_code == 200
    assert preflight.status_code == 200

    monkeypatch.setenv("VSS_BACKEND_TOKEN", "expected-token")
    assert client.get("/api/videos/").status_code == 401
    assert (
        client.get(
            "/api/videos/",
            headers={"X-VSS-Backend-Token": "incorrect-token"},
        ).status_code
        == 401
    )
    assert (
        client.get(
            "/api/videos/",
            headers={"X-VSS-Backend-Token": "expected-token"},
        ).status_code
        == 200
    )


def test_rate_limit_blocks_the_request_without_running_the_endpoint(monkeypatch):
    app = FastAPI()
    endpoint_calls = []
    app.add_middleware(
        create_rate_limiter(
            default_requests=1,
            default_window=30,
            endpoint_config={"/limited": {"requests": 1, "window": 30, "scope": "per_ip"}},
        )
    )

    @app.get("/limited")
    def limited():
        endpoint_calls.append(True)
        return {"ok": True}

    monkeypatch.setattr(limit_logger, "warning", lambda *_args, **_kwargs: None)
    client = TestClient(app)
    first = client.get("/limited")
    second = client.get("/limited")

    assert first.status_code == 200
    assert first.headers["x-ratelimit-remaining"] == "0"
    assert second.status_code == 429
    assert second.headers["retry-after"]
    assert second.json()["status"] == 429
    assert endpoint_calls == [True]


def test_rate_limit_excludes_health_and_scopes_clients():
    middleware = RateLimitMiddleware(
        lambda _scope, _receive, _send: None,
        default_limit=RateLimitConfig(requests=1, window_seconds=60, scope="per_ip"),
    )
    first = Request(
        {"type": "http", "method": "GET", "path": "/", "headers": [], "client": ("192.0.2.1", 1)}
    )
    second = Request(
        {"type": "http", "method": "GET", "path": "/", "headers": [], "client": ("192.0.2.2", 1)}
    )

    assert middleware._get_client_key(first, "per_ip") == "ip:192.0.2.1"
    assert middleware._get_client_key(second, "per_user") == "ip:192.0.2.2"
    assert middleware._get_client_key(first, "global") == "global"
    assert middleware._get_limit("/api/health/details").requests == 1
    assert "/api/health" in middleware.excluded_paths


def test_rate_limit_prunes_expired_entries(monkeypatch):
    middleware = RateLimitMiddleware(
        lambda _scope, _receive, _send: None,
        default_limit=RateLimitConfig(requests=1, window_seconds=10),
    )
    monkeypatch.setattr("middleware.rate_limit.time.time", lambda: 100.0)
    middleware._storage["key"] = [(89.0, 1)]

    assert middleware._is_allowed("key", middleware.default_limit) == (True, 0, 10)


def test_logging_middleware_records_and_returns_correlation_headers(monkeypatch):
    app = FastAPI()
    app.add_middleware(LoggingMiddleware)

    @app.get("/logged")
    def logged(request: Request):
        assert request.state.correlation_id == "correlation-42"
        return {"ok": True}

    events = []
    monkeypatch.setattr(request_logger, "info", lambda *args, **kwargs: events.append(args[0]))
    response = TestClient(app).get("/logged", headers={"X-Correlation-ID": "correlation-42"})

    assert response.status_code == 200
    assert response.headers["x-correlation-id"] == "correlation-42"
    assert response.headers["x-response-time"].endswith("s")
    assert events == ["Request started", "Request completed"]


def test_logging_middleware_adds_id_to_excluded_path(monkeypatch):
    app = FastAPI()
    app.add_middleware(LoggingMiddleware)

    @app.get("/api/health")
    def health():
        return {"status": "ok"}

    monkeypatch.setattr(request_logger, "info", lambda *_args, **_kwargs: None)
    response = TestClient(app).get("/api/health")
    assert response.status_code == 200
    assert response.headers["x-correlation-id"]
    assert "x-response-time" not in response.headers


def test_exception_handlers_cover_http_domain_and_unexpected_errors(monkeypatch):
    app = FastAPI()
    register_exception_handlers(app)
    app.add_exception_handler(HTTPException, http_exception_handler)

    @app.get("/domain")
    def domain_error():
        raise NotFoundException("video", "v-1")

    @app.get("/http")
    def http_error():
        raise HTTPException(status_code=418, detail="Teapot")

    @app.get("/unexpected")
    def unexpected_error():
        raise RuntimeError("sensitive internal details")

    unexpected_logs = []
    monkeypatch.setattr(
        logging.getLogger("errors").__class__,
        "exception",
        lambda self, message, **kwargs: unexpected_logs.append(message),
    )
    client = TestClient(app, raise_server_exceptions=False)

    domain = client.get("/domain")
    http = client.get("/http")
    unexpected = client.get("/unexpected")

    assert domain.status_code == 404
    assert domain.json()["extra"] == {"resource": "video", "identifier": "v-1"}
    assert http.status_code == 418
    assert http.json()["title"] == "Teapot"
    assert unexpected.status_code == 500
    assert unexpected.json()["detail"] == "An unexpected error occurred"
    assert "sensitive internal details" not in unexpected.text
    assert unexpected_logs == ["Unhandled exception"]
