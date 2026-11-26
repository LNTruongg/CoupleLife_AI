import json
import sys
from pathlib import Path
from types import SimpleNamespace

import httpx
import pytest
from fastapi import HTTPException
from fastapi.testclient import TestClient
from pydantic import ValidationError
from starlette.requests import Request

BASE_DIR = Path(__file__).resolve().parent.parent.parent
sys.path.insert(0, str(BASE_DIR))
sys.path.insert(0, str(BASE_DIR / "backend"))

from backend.app.api.v1 import route_pois
from backend.app.core.config import Settings
from backend.app.main import app
from backend.app.schemas.route_pois import RoutePoiDiscoveryRequest


def make_settings(
    *,
    environment="development",
    enabled=True,
    token="local-test-token",
    ai_service_url="http://127.0.0.1:8000/",
    configured_fields=None,
):
    fields = (
        set(configured_fields)
        if configured_fields is not None
        else {"ENV", "ENABLE_LOCAL_ROUTE_POI_PROXY", "INTERNAL_TOKEN"}
    )
    return SimpleNamespace(
        ENV=environment,
        ENABLE_LOCAL_ROUTE_POI_PROXY=enabled,
        INTERNAL_TOKEN=token,
        AI_SERVICE_URL=ai_service_url,
        ROUTE_POI_PROXY_TIMEOUT_SECONDS=12.0,
        model_fields_set=fields,
    )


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
            "path": "/api/v1/route-pois",
            "raw_path": b"/api/v1/route-pois",
            "query_string": b"",
            "headers": [],
            "server": server,
            "client": client,
            "app": SimpleNamespace(
                state=SimpleNamespace(route_poi_proxy_bind_host=bind_host)
            ),
        }
    )


def valid_request_body():
    return {
        "geometry": {
            "type": "LineString",
            "coordinates": [[106.7, 10.77], [106.71, 10.78]],
        },
        "corridor_radius_meters": 750,
        "preferred_categories": ["Cafe"],
        "preference_query": "quiet date",
    }


def candidate_body():
    return {
        "poi_id": "cafe-1",
        "name": "Route Cafe",
        "category": "Cafe",
        "address": "Example address",
        "district": "District 1",
        "latitude": 10.77,
        "longitude": 106.705,
        "price_min": 50000,
        "price_max": 100000,
        "price_mid": 75000,
        "community_stars": 4.5,
        "review_count": 20,
        "couple_score": 0.8,
        "opening_hours": "10:00-22:00",
        "distance_to_route_meters": 80,
        "nearest_route_coordinate": [106.705, 10.775],
        "nearest_segment_index": 0,
        "rank": 1,
        "ranking_score": 0.84,
        "score_breakdown": {"route_proximity": 0.9},
        "effective_weights": {"route_proximity": 1.0},
        "quality_source": "bayesian_rating",
        "route_progress": 0.5,
        "reason_tags": ["near_route"],
    }


def valid_response_body():
    return {
        "candidates": [candidate_body()],
        "candidate_count": 1,
        "corridor_radius_meters": 750,
        "ranking": {
            "method": "weighted_route_suitability_v1",
            "personalization_available": True,
            "preference_signals": ["preferred_categories", "semantic_query"],
            "weights": {"route_proximity": 0.3},
            "distance_measure": "straight_line_to_route",
            "skipped_invalid_candidate_count": 0,
        },
    }


def post_json_with_nonfinite_values(client, payload):
    return client.post(
        "/api/v1/route-pois",
        content=json.dumps(payload, allow_nan=True),
        headers={"Content-Type": "application/json"},
    )


@pytest.fixture
def proxy_client(monkeypatch):
    monkeypatch.setattr(route_pois, "settings", make_settings())
    previous_bind_host = getattr(app.state, "route_poi_proxy_bind_host", None)
    app.state.route_poi_proxy_bind_host = "127.0.0.1"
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
            delattr(app.state, "route_poi_proxy_bind_host")
        else:
            app.state.route_poi_proxy_bind_host = previous_bind_host


def install_fake_upstream(
    monkeypatch, *, status_code=200, body=None, error=None, json_error=None
):
    captured = {}

    class FakeResponse:
        def __init__(self):
            self.status_code = status_code

        def json(self):
            if json_error is not None:
                raise json_error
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

        async def __aexit__(self, exc_type, exc_value, traceback):
            return False

        async def post(self, url, *, json, headers):
            captured.update(url=url, json=json, headers=headers)
            if error is not None:
                raise error
            return FakeResponse()

    monkeypatch.setattr(route_pois.httpx, "AsyncClient", FakeAsyncClient)
    return captured


def test_proxy_is_disabled_by_default(monkeypatch):
    assert Settings.model_fields["ENABLE_LOCAL_ROUTE_POI_PROXY"].default is False
    assert Settings.model_fields["INTERNAL_TOKEN"].default == ""
    monkeypatch.delenv("ENV", raising=False)
    monkeypatch.delenv("ENABLE_LOCAL_ROUTE_POI_PROXY", raising=False)
    monkeypatch.delenv("INTERNAL_TOKEN", raising=False)
    defaults = Settings(_env_file=None)
    assert "ENV" not in defaults.model_fields_set
    assert "ENABLE_LOCAL_ROUTE_POI_PROXY" not in defaults.model_fields_set
    assert "INTERNAL_TOKEN" not in defaults.model_fields_set
    assert defaults.ENABLE_LOCAL_ROUTE_POI_PROXY is False

    monkeypatch.setattr(
        route_pois,
        "settings",
        make_settings(
            enabled=False,
            configured_fields={"ENV", "INTERNAL_TOKEN"},
        ),
    )

    with pytest.raises(HTTPException) as error:
        route_pois.require_local_route_poi_proxy(make_request())

    assert error.value.status_code == 404


def test_proxy_accepts_explicit_local_development_configuration(monkeypatch):
    monkeypatch.setattr(
        route_pois,
        "settings",
        Settings(
            _env_file=None,
            ENV="development",
            ENABLE_LOCAL_ROUTE_POI_PROXY=True,
            INTERNAL_TOKEN="local-test-token",
            AI_SERVICE_URL="http://127.0.0.1:8000",
        ),
    )

    assert route_pois.require_local_route_poi_proxy(make_request()) is None


def test_proxy_rejects_implicit_development_default(monkeypatch):
    monkeypatch.setattr(
        route_pois,
        "settings",
        make_settings(
            configured_fields={"ENABLE_LOCAL_ROUTE_POI_PROXY", "INTERNAL_TOKEN"},
        ),
    )

    with pytest.raises(HTTPException) as error:
        route_pois.require_local_route_poi_proxy(make_request())

    assert error.value.status_code == 404


def test_proxy_rejects_missing_feature_flag(monkeypatch):
    monkeypatch.setattr(
        route_pois,
        "settings",
        make_settings(
            configured_fields={"ENV", "INTERNAL_TOKEN"},
        ),
    )

    with pytest.raises(HTTPException) as error:
        route_pois.require_local_route_poi_proxy(make_request())

    assert error.value.status_code == 404


@pytest.mark.parametrize(
    ("environment", "server", "client", "bind_host"),
    [
        ("production", ("127.0.0.1", 8080), ("127.0.0.1", 51000), "127.0.0.1"),
        ("development", ("0.0.0.0", 8080), ("127.0.0.1", 51000), "127.0.0.1"),
        ("development", ("127.0.0.1", 8080), ("192.0.2.10", 51000), "127.0.0.1"),
        ("development", ("127.0.0.1", 8080), ("127.0.0.1", 51000), "0.0.0.0"),
    ],
)
def test_proxy_rejects_production_or_non_loopback_runtime(
    monkeypatch, environment, server, client, bind_host
):
    monkeypatch.setattr(
        route_pois,
        "settings",
        make_settings(environment=environment),
    )

    with pytest.raises(HTTPException) as error:
        route_pois.require_local_route_poi_proxy(
            make_request(server, client, bind_host)
        )

    assert error.value.status_code == 404


@pytest.mark.parametrize("host", ["127.0.0.1", "::1"])
def test_proxy_accepts_ipv4_and_ipv6_loopback(monkeypatch, host):
    monkeypatch.setattr(route_pois, "settings", make_settings())
    assert route_pois.require_local_route_poi_proxy(
        make_request(server=(host, 8080), client=(host, 51000), bind_host=host)
    ) is None


def test_proxy_rejects_missing_bind_attestation(monkeypatch):
    monkeypatch.setattr(route_pois, "settings", make_settings())

    with pytest.raises(HTTPException) as error:
        route_pois.require_local_route_poi_proxy(make_request(bind_host=None))

    assert error.value.status_code == 404


def test_proxy_rejects_missing_client_address(monkeypatch):
    monkeypatch.setattr(route_pois, "settings", make_settings())

    with pytest.raises(HTTPException) as error:
        route_pois.require_local_route_poi_proxy(make_request(client=None))

    assert error.value.status_code == 404


def test_proxy_requires_explicit_internal_token_configuration(monkeypatch):
    monkeypatch.setattr(
        route_pois,
        "settings",
        make_settings(configured_fields={"ENV", "ENABLE_LOCAL_ROUTE_POI_PROXY"}),
    )

    with pytest.raises(HTTPException) as error:
        route_pois.require_local_route_poi_proxy(make_request())

    assert error.value.status_code == 503


def test_proxy_rejects_empty_configured_internal_token(monkeypatch):
    monkeypatch.setattr(route_pois, "settings", make_settings(token=" "))

    with pytest.raises(HTTPException) as error:
        route_pois.require_local_route_poi_proxy(make_request())

    assert error.value.status_code == 503


def test_proxy_rejects_non_local_ai_service_url(monkeypatch):
    monkeypatch.setattr(
        route_pois,
        "settings",
        make_settings(ai_service_url="https://example.invalid"),
    )

    with pytest.raises(HTTPException) as error:
        route_pois.require_local_route_poi_proxy(make_request())

    assert error.value.status_code == 503


def test_proxy_rejects_dns_based_ai_service_url(monkeypatch):
    monkeypatch.setattr(
        route_pois,
        "settings",
        make_settings(ai_service_url="http://localhost:8000"),
    )

    with pytest.raises(HTTPException) as error:
        route_pois.require_local_route_poi_proxy(make_request())

    assert error.value.status_code == 503


def test_valid_route_request_is_forwarded_and_token_is_not_returned(
    proxy_client, monkeypatch
):
    upstream_body = valid_response_body()
    upstream_body["internal_token"] = "local-test-token"
    upstream_body["candidates"][0]["debug_value"] = "local-test-token"
    captured = install_fake_upstream(
        monkeypatch,
        body=upstream_body,
    )

    response = proxy_client.post("/api/v1/route-pois", json=valid_request_body())

    assert response.status_code == 200
    assert response.json() == valid_response_body()
    assert captured["url"] == "http://127.0.0.1:8000/api/internal/route-pois"
    assert captured["timeout"] == 12.0
    assert captured["trust_env"] is False
    assert captured["follow_redirects"] is False
    assert captured["headers"]["X-Internal-Token"] == "local-test-token"
    assert captured["json"]["geometry"]["coordinates"] == [
        [106.7, 10.77],
        [106.71, 10.78],
    ]
    assert captured["json"]["preferred_categories"] == ["Cafe"]
    assert "local-test-token" not in response.text


@pytest.mark.parametrize(
    "invalid_geometry",
    [
        {"type": "LineString", "coordinates": [[106.7, 10.77]]},
        {"type": "Polygon", "coordinates": [[106.7, 10.77], [106.71, 10.78]]},
        {"coordinates": [[106.7, 10.77], [106.71, 10.78]]},
        {"type": "LineString", "coordinates": [[181, 10.77], [106.71, 10.78]]},
        {"type": "LineString", "coordinates": [[106.7, 91], [106.71, 10.78]]},
        {
            "type": "LineString",
            "coordinates": [[106.7, 10.77], [106.71, 10.78]],
            "unsupported": True,
        },
    ],
)
def test_invalid_geojson_is_rejected_without_upstream_call(
    proxy_client, monkeypatch, invalid_geometry
):
    captured = install_fake_upstream(monkeypatch, body=valid_response_body())
    payload = valid_request_body()
    payload["geometry"] = invalid_geometry

    response = proxy_client.post("/api/v1/route-pois", json=payload)

    assert response.status_code == 422
    assert captured == {}


@pytest.mark.parametrize(
    ("geometry", "radius"),
    [
        (
            {"type": "LineString", "coordinates": [[float("nan"), 10.77], [106.71, 10.78]]},
            750,
        ),
        (
            {"type": "LineString", "coordinates": [[106.7, float("inf")], [106.71, 10.78]]},
            750,
        ),
        (
            {"type": "LineString", "coordinates": [[106.7, 10.77], [106.71, 10.78]]},
            float("inf"),
        ),
    ],
)
def test_request_schema_rejects_nonfinite_values(geometry, radius):
    payload = valid_request_body()
    payload["geometry"] = geometry
    payload["corridor_radius_meters"] = radius

    with pytest.raises(ValidationError):
        RoutePoiDiscoveryRequest.model_validate(payload)


@pytest.mark.parametrize(
    "payload",
    [
        {
            **valid_request_body(),
            "geometry": {
                "type": "LineString",
                "coordinates": [[float("nan"), 10.77], [106.71, 10.78]],
            },
        },
        {
            **valid_request_body(),
            "geometry": {
                "type": "LineString",
                "coordinates": [[106.7, float("inf")], [106.71, 10.78]],
            },
        },
        {**valid_request_body(), "corridor_radius_meters": float("inf")},
    ],
)
def test_nonfinite_json_inputs_are_rejected_without_leaking_values(
    proxy_client, monkeypatch, payload
):
    captured = install_fake_upstream(monkeypatch, body=valid_response_body())

    response = post_json_with_nonfinite_values(proxy_client, payload)

    assert response.status_code == 422
    assert "input" not in response.text
    assert "NaN" not in response.text
    assert "Infinity" not in response.text
    assert captured == {}


@pytest.mark.parametrize(
    "invalid_fields",
    [
        {"corridor_radius_meters": -1},
        {"corridor_radius_meters": 50_001},
        {"preference_query": "x" * 301},
        {"unknown_ranking_field": "unsupported"},
    ],
)
def test_invalid_optional_ranking_fields_are_rejected(
    proxy_client, monkeypatch, invalid_fields
):
    captured = install_fake_upstream(monkeypatch, body=valid_response_body())
    payload = valid_request_body()
    payload.update(invalid_fields)

    response = proxy_client.post("/api/v1/route-pois", json=payload)

    assert response.status_code == 422
    assert captured == {}


@pytest.mark.parametrize(
    ("upstream_status", "expected_status"),
    [(422, 422), (503, 503), (504, 504), (500, 502)],
)
def test_upstream_http_failures_are_mapped(
    proxy_client, monkeypatch, upstream_status, expected_status
):
    install_fake_upstream(
        monkeypatch,
        status_code=upstream_status,
        body={"detail": "upstream error containing local-test-token"},
    )

    response = proxy_client.post("/api/v1/route-pois", json=valid_request_body())

    assert response.status_code == expected_status
    assert "local-test-token" not in response.text
    assert "candidates" not in response.json()


def test_upstream_timeout_maps_to_gateway_timeout(proxy_client, monkeypatch):
    install_fake_upstream(
        monkeypatch,
        error=httpx.ReadTimeout("synthetic timeout"),
    )

    response = proxy_client.post("/api/v1/route-pois", json=valid_request_body())

    assert response.status_code == 504
    assert "local-test-token" not in response.text


def test_upstream_connection_failure_maps_to_service_unavailable(
    proxy_client, monkeypatch, caplog
):
    install_fake_upstream(
        monkeypatch,
        error=httpx.ConnectError("failed with local-test-token"),
    )

    response = proxy_client.post("/api/v1/route-pois", json=valid_request_body())

    assert response.status_code == 503
    assert "local-test-token" not in response.text
    assert "local-test-token" not in caplog.text
    assert "candidates" not in response.json()


@pytest.mark.parametrize(
    "upstream_body",
    [
        None,
        {"candidates": "invalid", "candidate_count": 1},
        {"candidates": [], "candidate_count": 1, "corridor_radius_meters": 750},
        {
            "candidates": [{**candidate_body(), "nearest_route_coordinate": [181, 0]}],
            "candidate_count": 1,
            "corridor_radius_meters": 750,
        },
        {
            "candidates": [{**candidate_body(), "nearest_route_coordinate": [float("inf"), 0]}],
            "candidate_count": 1,
            "corridor_radius_meters": 750,
        },
        {
            "candidates": [{**candidate_body(), "score_breakdown": {"route_proximity": 1.1}}],
            "candidate_count": 1,
            "corridor_radius_meters": 750,
        },
        {
            "candidates": [candidate_body()],
            "candidate_count": 1,
            "corridor_radius_meters": float("nan"),
        },
    ],
)
def test_invalid_upstream_response_maps_to_bad_gateway(
    proxy_client, monkeypatch, upstream_body
):
    install_fake_upstream(
        monkeypatch,
        body=upstream_body,
    )

    response = proxy_client.post("/api/v1/route-pois", json=valid_request_body())

    assert response.status_code == 502
    assert "local-test-token" not in response.text
    assert "candidates" not in response.json()


def test_token_in_validated_upstream_field_is_never_returned(
    proxy_client, monkeypatch
):
    upstream_body = valid_response_body()
    upstream_body["candidates"][0]["name"] = "local-test-token"
    install_fake_upstream(monkeypatch, body=upstream_body)

    response = proxy_client.post("/api/v1/route-pois", json=valid_request_body())

    assert response.status_code == 502
    assert "local-test-token" not in response.text


def test_malformed_upstream_json_maps_to_bad_gateway(proxy_client, monkeypatch):
    install_fake_upstream(
        monkeypatch,
        json_error=ValueError("malformed response with local-test-token"),
    )

    response = proxy_client.post("/api/v1/route-pois", json=valid_request_body())

    assert response.status_code == 502
    assert "local-test-token" not in response.text


def test_untrusted_origin_is_not_allowed_by_cors(proxy_client):
    response = proxy_client.options(
        "/api/v1/route-pois",
        headers={
            "Origin": "https://attacker.example",
            "Access-Control-Request-Method": "POST",
        },
    )

    assert response.status_code == 400
    assert "access-control-allow-origin" not in response.headers
