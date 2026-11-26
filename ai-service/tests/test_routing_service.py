import json
import socket
import urllib.error

import pytest
from pydantic import ValidationError

import config as cfg
import routing_service
from schemas import RouteRequest
from routing_service import (
    NoRouteFoundError,
    RoutingProviderError,
    RoutingTimeoutError,
    calculate_route,
)


class FakeResponse:
    def __init__(self, payload):
        self.payload = json.dumps(payload).encode("utf-8")

    def __enter__(self):
        return self

    def __exit__(self, exc_type, exc_value, traceback):
        return False

    def read(self):
        return self.payload


def valid_request():
    return RouteRequest(
        origin={"latitude": 10.7769, "longitude": 106.7009},
        destination={"latitude": 10.8494, "longitude": 106.7537},
    )


def route_payload():
    return {
        "code": "Ok",
        "routes": [
            {
                "distance": 12345.6,
                "duration": 2345.7,
                "geometry": {
                    "type": "LineString",
                    "coordinates": [[106.7009, 10.7769], [106.72, 10.80], [106.7537, 10.8494]],
                },
            }
        ],
    }


def test_calculate_route_returns_geojson_and_uses_configured_osrm_url(monkeypatch):
    captured = {}

    def fake_urlopen(request, timeout):
        captured["url"] = request.full_url
        captured["timeout"] = timeout
        return FakeResponse(route_payload())

    monkeypatch.setattr(cfg, "ROUTING_PROVIDER_URL", "https://osrm.example.test")
    monkeypatch.setattr(cfg, "ROUTING_TIMEOUT_SECONDS", 7.5)
    monkeypatch.setattr(routing_service.urllib.request, "urlopen", fake_urlopen)

    result = calculate_route(valid_request())

    assert result.geometry.type == "LineString"
    assert result.geometry.coordinates[0] == (106.7009, 10.7769)
    assert result.distance_meters == 12345.6
    assert result.duration_seconds == 2345.7
    assert result.origin.latitude == 10.7769
    assert result.destination.longitude == 106.7537
    assert result.provider.name == "OSRM"
    assert result.provider.profile == "driving"
    assert captured["url"].startswith("https://osrm.example.test/route/v1/driving/")
    assert "geometries=geojson" in captured["url"]
    assert captured["timeout"] == 7.5


def test_calculate_route_raises_when_provider_finds_no_route(monkeypatch):
    monkeypatch.setattr(
        routing_service.urllib.request,
        "urlopen",
        lambda request, timeout: FakeResponse({"code": "NoRoute", "routes": []}),
    )

    with pytest.raises(NoRouteFoundError):
        calculate_route(valid_request())


def test_calculate_route_maps_provider_timeout(monkeypatch):
    def timeout(*args, **kwargs):
        raise socket.timeout("timed out")

    monkeypatch.setattr(routing_service.urllib.request, "urlopen", timeout)

    with pytest.raises(RoutingTimeoutError):
        calculate_route(valid_request())


def test_calculate_route_maps_provider_http_error(monkeypatch):
    def http_error(*args, **kwargs):
        raise urllib.error.HTTPError(
            "https://osrm.example.test/route", 503, "unavailable", hdrs=None, fp=None
        )

    monkeypatch.setattr(routing_service.urllib.request, "urlopen", http_error)

    with pytest.raises(RoutingProviderError, match="HTTP 503"):
        calculate_route(valid_request())


@pytest.mark.parametrize(
    ("latitude", "longitude"),
    [(91.0, 0.0), (0.0, 181.0), (float("nan"), 0.0)],
)
def test_route_request_rejects_invalid_coordinates(latitude, longitude):
    with pytest.raises(ValidationError):
        RouteRequest(
            origin={"latitude": latitude, "longitude": longitude},
            destination={"latitude": 10.0, "longitude": 106.0},
        )


def test_calculate_route_rejects_malformed_provider_geometry(monkeypatch):
    malformed = route_payload()
    malformed["routes"][0]["geometry"] = {"type": "LineString", "coordinates": [[106.7, 10.7]]}
    monkeypatch.setattr(
        routing_service.urllib.request,
        "urlopen",
        lambda request, timeout: FakeResponse(malformed),
    )

    with pytest.raises(RoutingProviderError, match="malformed route geometry"):
        calculate_route(valid_request())


def test_calculate_route_rejects_malformed_provider_route_list(monkeypatch):
    monkeypatch.setattr(
        routing_service.urllib.request,
        "urlopen",
        lambda request, timeout: FakeResponse({"code": "Ok", "routes": "invalid"}),
    )

    with pytest.raises(RoutingProviderError, match="malformed route list"):
        calculate_route(valid_request())
