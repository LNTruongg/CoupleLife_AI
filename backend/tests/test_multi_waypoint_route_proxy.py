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

from backend.app.api.v1 import multi_waypoint_routing
from backend.app.core.config import Settings
from backend.app.main import app


INTERNAL_TOKEN = "local-test-internal-token"


def make_settings(
    *,
    environment="development",
    enabled=True,
    token=INTERNAL_TOKEN,
    ai_service_url="http://127.0.0.1:8000/",
    configured_fields=None,
):
    fields = (
        set(configured_fields)
        if configured_fields is not None
        else {"ENV", "ENABLE_LOCAL_MULTI_WAYPOINT_PROXY", "INTERNAL_TOKEN"}
    )
    return SimpleNamespace(
        ENV=environment,
        ENABLE_LOCAL_MULTI_WAYPOINT_PROXY=enabled,
        INTERNAL_TOKEN=token,
        AI_SERVICE_URL=ai_service_url,
        MULTI_WAYPOINT_PROXY_TIMEOUT_SECONDS=35.0,
        model_fields_set=fields,
    )


def valid_request_body():
    return {
        "request_id": "multi-route-test-1",
        "waypoints": [
            {
                "waypoint_id": "origin",
                "role": "origin",
                "coordinate": {"latitude": 10.77, "longitude": 106.7},
            },
            {
                "waypoint_id": "poi:selection-1",
                "role": "intermediate",
                "coordinate": {"latitude": 10.775, "longitude": 106.705},
            },
            {
                "waypoint_id": "destination",
                "role": "destination",
                "coordinate": {"latitude": 10.78, "longitude": 106.71},
            },
        ],
    }


def valid_response_body():
    coordinates = [[106.7, 10.77], [106.705, 10.775], [106.71, 10.78]]
    request = valid_request_body()
    waypoints = [
        {
            "waypoint_id": stop["waypoint_id"],
            "role": stop["role"],
            "order": index,
            "original_coordinate": stop["coordinate"],
            "snapped_coordinate": stop["coordinate"],
            "snap_distance_meters": 0.0,
        }
        for index, stop in enumerate(request["waypoints"])
    ]
    return {
        "request_id": request["request_id"],
        "status": "success",
        "provider": {"name": "OSRM", "profile": "driving"},
        "geometry": {"type": "LineString", "coordinates": coordinates},
        "distance_meters": 2000.0,
        "duration_seconds": 400.0,
        "waypoints": waypoints,
        "legs": [
            {
                "leg_index": 0,
                "origin_waypoint_id": "origin",
                "destination_waypoint_id": "poi:selection-1",
                "geometry": {
                    "type": "LineString",
                    "coordinates": coordinates[:2],
                },
                "distance_meters": 1000.0,
                "duration_seconds": 200.0,
            },
            {
                "leg_index": 1,
                "origin_waypoint_id": "poi:selection-1",
                "destination_waypoint_id": "destination",
                "geometry": {
                    "type": "LineString",
                    "coordinates": coordinates[1:],
                },
                "distance_meters": 1000.0,
                "duration_seconds": 200.0,
            },
        ],
    }


def proxy_request(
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
            "path": "/api/v1/routes/multi-waypoint",
            "raw_path": b"/api/v1/routes/multi-waypoint",
            "query_string": b"",
            "headers": [],
            "server": server,
            "client": client,
            "app": SimpleNamespace(
                state=SimpleNamespace(local_ai_proxy_bind_host=bind_host)
            ),
        }
    )


@pytest.fixture
def proxy_client(monkeypatch):
    monkeypatch.setattr(multi_waypoint_routing, "settings", make_settings())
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
    error=None,
):
    captured = {}

    class FakeResponse:
        def __init__(self):
            self.status_code = status_code
            self.content = b"response-body"

        def json(self):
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

    monkeypatch.setattr(multi_waypoint_routing.httpx, "AsyncClient", FakeAsyncClient)
    return captured


def test_proxy_is_disabled_by_default():
    assert Settings.model_fields["ENABLE_LOCAL_MULTI_WAYPOINT_PROXY"].default is False
    defaults = Settings(_env_file=None)
    assert defaults.ENABLE_LOCAL_MULTI_WAYPOINT_PROXY is False


def test_proxy_forwards_exact_order_and_internal_token_to_fixed_endpoint(
    proxy_client, monkeypatch
):
    request_body = valid_request_body()
    captured = install_fake_upstream(
        monkeypatch,
        body=valid_response_body(),
    )

    response = proxy_client.post("/api/v1/routes/multi-waypoint", json=request_body)

    assert response.status_code == 200
    assert response.json() == valid_response_body()
    assert captured["url"] == "http://127.0.0.1:8000/api/internal/route-multi-waypoint"
    assert captured["json"] == request_body
    assert captured["headers"]["X-Internal-Token"] == INTERNAL_TOKEN
    assert captured["timeout"] == 35.0
    assert captured["trust_env"] is False
    assert captured["follow_redirects"] is False
    assert INTERNAL_TOKEN not in response.text


def test_request_validation_rejects_arbitrary_provider_url_without_upstream_call(
    proxy_client, monkeypatch
):
    captured = install_fake_upstream(monkeypatch, body=valid_response_body())
    request_body = valid_request_body()
    request_body["provider_url"] = "http://attacker.example/route"

    response = proxy_client.post("/api/v1/routes/multi-waypoint", json=request_body)

    assert response.status_code == 422
    assert captured == {}
    assert "attacker.example" not in response.text


def test_invalid_waypoint_sequence_is_rejected_without_upstream_call(proxy_client, monkeypatch):
    captured = install_fake_upstream(monkeypatch, body=valid_response_body())
    request_body = valid_request_body()
    request_body["waypoints"][1]["role"] = "destination"

    response = proxy_client.post("/api/v1/routes/multi-waypoint", json=request_body)

    assert response.status_code == 422
    assert captured == {}


def test_upstream_timeout_is_sanitized(proxy_client, monkeypatch):
    install_fake_upstream(
        monkeypatch,
        error=httpx.ReadTimeout(f"upstream leaked {INTERNAL_TOKEN}"),
    )

    response = proxy_client.post(
        "/api/v1/routes/multi-waypoint",
        json=valid_request_body(),
    )

    assert response.status_code == 504
    assert INTERNAL_TOKEN not in response.text
    assert "upstream leaked" not in response.text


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

    response = proxy_client.post(
        "/api/v1/routes/multi-waypoint",
        json=valid_request_body(),
    )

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

    response = proxy_client.post(
        "/api/v1/routes/multi-waypoint",
        json=valid_request_body(),
    )

    assert response.status_code == 502
    assert INTERNAL_TOKEN not in response.text
    assert "invalid JSON" not in response.text


def test_response_identity_and_original_waypoints_must_match_request(
    proxy_client, monkeypatch
):
    upstream = valid_response_body()
    upstream["request_id"] = "another-request"
    install_fake_upstream(monkeypatch, body=upstream)

    response = proxy_client.post(
        "/api/v1/routes/multi-waypoint",
        json=valid_request_body(),
    )

    assert response.status_code == 502
    assert "another-request" not in response.text


def test_upstream_response_cannot_reflect_internal_token(proxy_client, monkeypatch):
    upstream = valid_response_body()
    upstream["waypoints"][1]["waypoint_id"] = INTERNAL_TOKEN
    upstream["legs"][0]["destination_waypoint_id"] = INTERNAL_TOKEN
    upstream["legs"][1]["origin_waypoint_id"] = INTERNAL_TOKEN
    install_fake_upstream(monkeypatch, body=upstream)

    response = proxy_client.post(
        "/api/v1/routes/multi-waypoint",
        json=valid_request_body(),
    )

    assert response.status_code == 502
    assert INTERNAL_TOKEN not in response.text


def test_proxy_rejects_non_loopback_client():
    from backend.app.api.v1.multi_waypoint_routing import require_local_multi_waypoint_proxy

    with pytest.raises(HTTPException) as error:
        require_local_multi_waypoint_proxy(
            proxy_request(client=("192.0.2.5", 51000))
        )

    assert getattr(error.value, "status_code", None) == 404

