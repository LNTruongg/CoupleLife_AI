import json
import sys
from pathlib import Path
from types import SimpleNamespace

import httpx
import pytest
from fastapi import HTTPException
from fastapi.testclient import TestClient
from starlette.requests import Request

BASE_DIR = Path(__file__).resolve().parent.parent.parent
sys.path.insert(0, str(BASE_DIR))
sys.path.insert(0, str(BASE_DIR / "backend"))

from backend.app.api.v1 import routing
from backend.app.core.config import Settings
from backend.app.main import app


INTERNAL_TOKEN = "local-test-internal-token"


def make_settings(
    *,
    environment="development",
    enabled=True,
    token=INTERNAL_TOKEN,
    ai_service_url="http://127.0.0.1:8000/",
    timeout=20.0,
    configured_fields=None,
):
    fields = (
        set(configured_fields)
        if configured_fields is not None
        else {"ENV", "ENABLE_LOCAL_ROUTE_PROXY", "INTERNAL_TOKEN"}
    )
    return SimpleNamespace(
        ENV=environment,
        ENABLE_LOCAL_ROUTE_PROXY=enabled,
        INTERNAL_TOKEN=token,
        AI_SERVICE_URL=ai_service_url,
        ROUTE_PROXY_TIMEOUT_SECONDS=timeout,
        model_fields_set=fields,
    )


def valid_request_body():
    return {
        "origin": {"latitude": 10.77, "longitude": 106.7},
        "destination": {"latitude": 10.78, "longitude": 106.71},
    }


def valid_response_body():
    return {
        "origin": {"latitude": 10.77, "longitude": 106.7},
        "destination": {"latitude": 10.78, "longitude": 106.71},
        "distance_meters": 1500.0,
        "duration_seconds": 300.0,
        "geometry": {
            "type": "LineString",
            "coordinates": [
                [106.7, 10.77],
                [106.705, 10.775],
                [106.71, 10.78],
            ],
        },
        "provider": {
            "name": "OSRM",
            "profile": "driving",
        },
    }


def make_request(
    server=("127.0.0.1", 8080),
    client=("127.0.0.1", 51000),
    bind_host="127.0.0.1",
):
    return Request(
        {
            "type": "http",
            "asgi": {"version": "3.0", "spec_version": "2.3"},
            "http_version": "1.1",
            "method": "POST",
            "scheme": "http",
            "path": "/api/v1/routes",
            "raw_path": b"/api/v1/routes",
            "query_string": b"",
            "headers": [],
            "server": server,
            "client": client,
            "app": SimpleNamespace(
                state=SimpleNamespace(local_ai_proxy_bind_host=bind_host)
            ),
        }
    )


def post_json_with_nonfinite_values(client, payload):
    return client.post(
        "/api/v1/routes",
        content=json.dumps(payload, allow_nan=True),
        headers={"Content-Type": "application/json"},
    )


@pytest.fixture
def proxy_client(monkeypatch):
    monkeypatch.setattr(routing, "settings", make_settings())
    previous_bind_host = getattr(app.state, "local_ai_proxy_bind_host", None)
    app.state.local_ai_proxy_bind_host = "127.0.0.1"
    client = TestClient(
        app,
        base_url="http://127.0.0.1:8080",
        client=("127.0.0.1", 51000),
    )
    try:
        yield client
    finally:
        client.close()
        if previous_bind_host is None:
            delattr(app.state, "local_ai_proxy_bind_host")
        else:
            app.state.local_ai_proxy_bind_host = previous_bind_host


def install_fake_upstream(
    monkeypatch,
    *,
    status_code=200,
    body=None,
    content=None,
    error=None,
    json_error=None,
):
    captured = {}

    class FakeResponse:
        def __init__(self):
            self.status_code = status_code
            if content is not None:
                self.content = content
            elif isinstance(body, (bytes, bytearray)):
                self.content = bytes(body)
            elif isinstance(body, str):
                self.content = body.encode("utf-8")
            elif body is not None and not isinstance(body, Exception):
                self.content = json.dumps(body).encode("utf-8")
            else:
                self.content = b"response-body"

        def json(self):
            if json_error is not None:
                raise json_error
            if isinstance(body, Exception):
                raise body
            return body

    class FakeAsyncClient:
        def __init__(self, *, timeout, trust_env, follow_redirects):
            captured.update(
                timeout=timeout,
                trust_env=trust_env,
                follow_redirects=follow_redirects,
            )

        async def __aenter__(self):
            return self

        async def __aexit__(self, exc_type, exc, traceback):
            return False

        async def post(self, url, *, json, headers):
            captured.update(url=url, json=json, headers=headers)
            if error is not None:
                raise error
            return FakeResponse()

    monkeypatch.setattr(routing.httpx, "AsyncClient", FakeAsyncClient)
    return captured


def test_proxy_is_disabled_by_default(monkeypatch):
    assert Settings.model_fields["ENABLE_LOCAL_ROUTE_PROXY"].default is False
    monkeypatch.delenv("ENV", raising=False)
    monkeypatch.delenv("ENABLE_LOCAL_ROUTE_PROXY", raising=False)
    monkeypatch.delenv("INTERNAL_TOKEN", raising=False)
    defaults = Settings(_env_file=None)
    assert defaults.ENABLE_LOCAL_ROUTE_PROXY is False
    assert "ENABLE_LOCAL_ROUTE_PROXY" not in defaults.model_fields_set

    monkeypatch.setattr(
        routing,
        "settings",
        make_settings(
            enabled=False,
            configured_fields={"ENV", "INTERNAL_TOKEN"},
        ),
    )

    with pytest.raises(HTTPException) as error:
        routing.require_local_route_proxy(make_request())

    assert error.value.status_code == 404


def test_proxy_accepts_explicit_local_development_configuration(monkeypatch):
    monkeypatch.setattr(
        routing,
        "settings",
        Settings(
            _env_file=None,
            ENV="development",
            ENABLE_LOCAL_ROUTE_PROXY=True,
            INTERNAL_TOKEN="local-test-token",
            AI_SERVICE_URL="http://127.0.0.1:8000",
        ),
    )

    assert routing.require_local_route_proxy(make_request()) is None


def test_proxy_rejects_missing_feature_flag(monkeypatch):
    monkeypatch.setattr(
        routing,
        "settings",
        make_settings(
            configured_fields={"ENV", "INTERNAL_TOKEN"},
        ),
    )

    with pytest.raises(HTTPException) as error:
        routing.require_local_route_proxy(make_request())

    assert error.value.status_code == 404


def test_proxy_rejects_non_development_environment(monkeypatch):
    monkeypatch.setattr(
        routing,
        "settings",
        make_settings(
            environment="production",
            configured_fields={"ENV", "ENABLE_LOCAL_ROUTE_PROXY", "INTERNAL_TOKEN"},
        ),
    )

    with pytest.raises(HTTPException) as error:
        routing.require_local_route_proxy(make_request())

    assert error.value.status_code == 404


def test_proxy_rejects_non_loopback_client():
    with pytest.raises(HTTPException) as error:
        routing.require_local_route_proxy(
            make_request(client=("192.0.2.5", 51000))
        )

    assert error.value.status_code == 404


def test_proxy_rejects_non_loopback_server():
    with pytest.raises(HTTPException) as error:
        routing.require_local_route_proxy(
            make_request(server=("192.0.2.5", 8080))
        )

    assert error.value.status_code == 404


def test_proxy_rejects_non_loopback_bind_host():
    with pytest.raises(HTTPException) as error:
        routing.require_local_route_proxy(
            make_request(bind_host="192.0.2.5")
        )

    assert error.value.status_code == 404


def test_proxy_rejects_missing_bind_attestation(monkeypatch):
    """Ensure missing bind attestation is rejected."""
    monkeypatch.setattr(routing, "settings", make_settings())
    request = make_request(bind_host=None)
    with pytest.raises(HTTPException) as error:
        routing.require_local_route_proxy(request)
    assert error.value.status_code == 404


def test_app_instance_defaults_to_loopback_bind_host():
    """Verify FastAPI app instance initializes loopback bind host on app object for reliable uvicorn startup."""
    assert getattr(app.state, "local_ai_proxy_bind_host", None) == "127.0.0.1"
    assert getattr(app.state, "route_poi_proxy_bind_host", None) == "127.0.0.1"


def test_real_app_loopback_proxy_call_without_manual_app_state_tampering(monkeypatch):
    """Verify that a request to the actual app instance over loopback passes the security guard."""
    monkeypatch.setattr(routing, "settings", make_settings())
    client = TestClient(app, base_url="http://127.0.0.1:8080", client=("127.0.0.1", 51000))
    try:
        install_fake_upstream(monkeypatch, body=valid_response_body())
        response = client.post("/api/v1/routes", json=valid_request_body())
        assert response.status_code == 200
    finally:
        client.close()


def test_settings_discovers_parent_or_backend_env(tmp_path):
    """Verify settings loads env file from multiple candidate paths."""
    env_file = tmp_path / ".env"
    env_file.write_text("ENV=development\nENABLE_LOCAL_ROUTE_PROXY=true\nINTERNAL_TOKEN=discovered-token\n")
    s = Settings(_env_file=str(env_file))
    assert s.ENV == "development"
    assert s.ENABLE_LOCAL_ROUTE_PROXY is True
    assert s.INTERNAL_TOKEN == "discovered-token"
    assert {"ENV", "ENABLE_LOCAL_ROUTE_PROXY", "INTERNAL_TOKEN"}.issubset(s.model_fields_set)


def test_proxy_requires_internal_token(monkeypatch):
    monkeypatch.setattr(
        routing,
        "settings",
        make_settings(
            token="",
            configured_fields={"ENV", "ENABLE_LOCAL_ROUTE_PROXY", "INTERNAL_TOKEN"},
        ),
    )

    with pytest.raises(HTTPException) as error:
        routing.require_local_route_proxy(make_request())

    assert error.value.status_code == 503


def test_proxy_requires_valid_local_ai_service_url(monkeypatch):
    monkeypatch.setattr(
        routing,
        "settings",
        make_settings(ai_service_url="http://external-host.example:8000/"),
    )

    with pytest.raises(HTTPException) as error:
        routing.require_local_route_proxy(make_request())

    assert error.value.status_code == 503


def test_proxy_forwards_exact_request_and_internal_token_to_fixed_endpoint(
    proxy_client, monkeypatch
):
    request_body = valid_request_body()
    response_body = valid_response_body()
    captured = install_fake_upstream(monkeypatch, body=response_body)

    response = proxy_client.post("/api/v1/routes", json=request_body)

    assert response.status_code == 200
    assert response.json() == response_body
    assert captured["url"] == "http://127.0.0.1:8000/api/internal/route"
    assert captured["json"] == request_body
    assert captured["headers"]["X-Internal-Token"] == INTERNAL_TOKEN
    assert captured["headers"]["Accept"] == "application/json"
    assert captured["timeout"] == 20.0
    assert captured["trust_env"] is False
    assert captured["follow_redirects"] is False
    assert INTERNAL_TOKEN not in response.text


def test_request_validation_rejects_extra_fields(proxy_client, monkeypatch):
    captured = install_fake_upstream(monkeypatch, body=valid_response_body())
    request_body = valid_request_body()
    request_body["provider_url"] = "http://attacker.example/route"

    response = proxy_client.post("/api/v1/routes", json=request_body)

    assert response.status_code == 422
    assert captured == {}
    assert "attacker.example" not in response.text


def test_request_validation_rejects_non_numeric_coordinates(proxy_client, monkeypatch):
    captured = install_fake_upstream(monkeypatch, body=valid_response_body())
    request_body = valid_request_body()
    request_body["origin"]["latitude"] = "10.77"

    response = proxy_client.post("/api/v1/routes", json=request_body)

    assert response.status_code == 422
    assert captured == {}

    request_body["origin"]["latitude"] = True
    response = proxy_client.post("/api/v1/routes", json=request_body)
    assert response.status_code == 422


def test_request_validation_rejects_non_finite_coordinates(proxy_client, monkeypatch):
    captured = install_fake_upstream(monkeypatch, body=valid_response_body())
    request_body = valid_request_body()
    request_body["origin"]["latitude"] = float("nan")

    response = post_json_with_nonfinite_values(proxy_client, request_body)

    assert response.status_code == 422
    assert captured == {}


def test_request_validation_rejects_out_of_range_coordinates(proxy_client, monkeypatch):
    captured = install_fake_upstream(monkeypatch, body=valid_response_body())
    request_body = valid_request_body()
    request_body["origin"]["latitude"] = 91.0

    response = proxy_client.post("/api/v1/routes", json=request_body)

    assert response.status_code == 422
    assert captured == {}


def test_request_body_size_limit_via_content_length(proxy_client):
    large_payload = "a" * (16 * 1024 + 1)
    response = proxy_client.post(
        "/api/v1/routes",
        content=large_payload,
        headers={"Content-Length": str(len(large_payload))},
    )
    assert response.status_code == 413


def test_request_body_invalid_content_length(proxy_client):
    response = proxy_client.post(
        "/api/v1/routes",
        content="{}",
        headers={"Content-Length": "not-a-number"},
    )
    assert response.status_code == 400


def test_upstream_timeout_is_sanitized(proxy_client, monkeypatch):
    install_fake_upstream(
        monkeypatch,
        error=httpx.ReadTimeout(f"upstream leaked {INTERNAL_TOKEN}"),
    )

    response = proxy_client.post("/api/v1/routes", json=valid_request_body())

    assert response.status_code == 504
    assert INTERNAL_TOKEN not in response.text
    assert "upstream leaked" not in response.text


def test_upstream_request_error_returns_503(proxy_client, monkeypatch):
    install_fake_upstream(
        monkeypatch,
        error=httpx.ConnectError(f"connection error {INTERNAL_TOKEN}"),
    )

    response = proxy_client.post("/api/v1/routes", json=valid_request_body())

    assert response.status_code == 503
    assert INTERNAL_TOKEN not in response.text
    assert "connection error" not in response.text


@pytest.mark.parametrize(
    ("upstream_status", "expected_status"),
    [(404, 404), (422, 422), (503, 503), (504, 504), (500, 502)],
)
def test_upstream_statuses_are_mapped_to_sanitized_errors(
    proxy_client, monkeypatch, upstream_status, expected_status
):
    install_fake_upstream(
        monkeypatch,
        status_code=upstream_status,
        body={"detail": f"sensitive detail {INTERNAL_TOKEN}"},
    )

    response = proxy_client.post("/api/v1/routes", json=valid_request_body())

    assert response.status_code == expected_status
    assert INTERNAL_TOKEN not in response.text
    assert "sensitive detail" not in response.text


@pytest.mark.parametrize(
    "body",
    [
        {"not": "a route"},
        ValueError("invalid JSON"),
    ],
)
def test_malformed_upstream_response_is_rejected_without_leaking_details(
    proxy_client, monkeypatch, body
):
    install_fake_upstream(monkeypatch, body=body)

    response = proxy_client.post("/api/v1/routes", json=valid_request_body())

    assert response.status_code == 502
    assert INTERNAL_TOKEN not in response.text
    assert "invalid JSON" not in response.text


def test_malformed_upstream_geometry_is_rejected(proxy_client, monkeypatch):
    upstream = valid_response_body()
    upstream["geometry"]["coordinates"] = [[106.7, 10.77]]  # Less than 2 coords
    install_fake_upstream(monkeypatch, body=upstream)

    response = proxy_client.post("/api/v1/routes", json=valid_request_body())

    assert response.status_code == 502


def test_upstream_response_size_limit(proxy_client, monkeypatch):
    install_fake_upstream(
        monkeypatch,
        content=b"x" * (8 * 1024 * 1024 + 1),
        body=valid_response_body(),
    )

    response = proxy_client.post("/api/v1/routes", json=valid_request_body())

    assert response.status_code == 502


def test_response_origin_and_destination_must_match_request(
    proxy_client, monkeypatch
):
    upstream = valid_response_body()
    upstream["origin"]["latitude"] = 10.999
    install_fake_upstream(monkeypatch, body=upstream)

    response = proxy_client.post("/api/v1/routes", json=valid_request_body())

    assert response.status_code == 502


def test_upstream_response_cannot_reflect_internal_token(
    proxy_client, monkeypatch
):
    upstream = valid_response_body()
    upstream["provider"]["name"] = f"OSRM-{INTERNAL_TOKEN}"
    install_fake_upstream(monkeypatch, body=upstream)

    response = proxy_client.post("/api/v1/routes", json=valid_request_body())

    assert response.status_code == 502
    assert INTERNAL_TOKEN not in response.text
