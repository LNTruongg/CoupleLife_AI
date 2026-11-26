import json
import socket
import urllib.error
import urllib.request

import pytest
from pydantic import ValidationError

import config as cfg
import routing_service
from schemas import (
    MAX_ROUTE_WAYPOINTS,
    MultiWaypointRouteRequest,
)
from routing_service import (
    InvalidWaypointError,
    NoRouteFoundError,
    RoutingProviderError,
    RoutingTimeoutError,
    calculate_multi_waypoint_route,
)


class FakeResponse:
    def __init__(self, payload: bytes):
        self.payload = payload

    def __enter__(self):
        return self

    def __exit__(self, exc_type, exc_value, traceback):
        return False

    def read(self, size=-1):
        return self.payload if size < 0 else self.payload[:size]


def request_body(count=3):
    waypoints = []
    for index in range(count):
        role = "origin" if index == 0 else (
            "destination" if index == count - 1 else "intermediate"
        )
        waypoints.append(
            {
                "waypoint_id": f"waypoint-{index}",
                "role": role,
                "coordinate": {
                    "latitude": 10.77 + index * 0.01,
                    "longitude": 106.70 + index * 0.01,
                },
            }
        )
    return {"request_id": "test-request-1", "waypoints": waypoints}


def valid_provider_payload(body=None):
    request = MultiWaypointRouteRequest.model_validate(body or request_body())
    positions = [
        [stop.coordinate.longitude, stop.coordinate.latitude]
        for stop in request.waypoints
    ]
    legs = []
    for index in range(len(positions) - 1):
        legs.append(
            {
                "distance": 100.0 + index,
                "duration": 20.0 + index,
                "steps": [
                    {
                        "geometry": {
                            "type": "LineString",
                            "coordinates": [positions[index], positions[index + 1]],
                        }
                    }
                ],
            }
        )
    return {
        "code": "Ok",
        "routes": [
            {
                "distance": sum(leg["distance"] for leg in legs),
                "duration": sum(leg["duration"] for leg in legs),
                "geometry": {"type": "LineString", "coordinates": positions},
                "legs": legs,
            }
        ],
        "waypoints": [{"location": position} for position in positions],
    }


def call_with_payload(monkeypatch, payload, body=None):
    captured = {}
    raw_payload = json.dumps(payload, allow_nan=True).encode("utf-8")

    def fake_open(provider_request):
        captured["url"] = provider_request.full_url
        captured["timeout"] = cfg.ROUTING_TIMEOUT_SECONDS
        return FakeResponse(raw_payload)

    monkeypatch.setattr(
        routing_service,
        "_open_multi_waypoint_provider_request",
        fake_open,
    )
    result = calculate_multi_waypoint_route(
        MultiWaypointRouteRequest.model_validate(body or request_body())
    )
    return result, captured


def test_request_accepts_two_and_ten_ordered_waypoints():
    minimum = MultiWaypointRouteRequest.model_validate(request_body(2))
    maximum = MultiWaypointRouteRequest.model_validate(request_body(MAX_ROUTE_WAYPOINTS))

    assert len(minimum.waypoints) == 2
    assert len(maximum.waypoints) == 10
    assert [stop.waypoint_id for stop in maximum.waypoints] == [
        f"waypoint-{index}" for index in range(10)
    ]


def test_request_keeps_distinct_stops_at_the_same_coordinates():
    body = request_body(3)
    body["waypoints"][1]["coordinate"] = body["waypoints"][0]["coordinate"].copy()

    request = MultiWaypointRouteRequest.model_validate(body)

    assert request.waypoints[0].coordinate == request.waypoints[1].coordinate
    assert request.waypoints[0].waypoint_id != request.waypoints[1].waypoint_id


@pytest.mark.parametrize(
    "body",
    [
        request_body(1),
        request_body(11),
        {
            "request_id": "bad-order",
            "waypoints": [
                {"waypoint_id": "a", "role": "intermediate", "coordinate": {"latitude": 1, "longitude": 1}},
                {"waypoint_id": "b", "role": "destination", "coordinate": {"latitude": 2, "longitude": 2}},
            ],
        },
        {
            "request_id": "bad-order",
            "waypoints": [
                {"waypoint_id": "a", "role": "origin", "coordinate": {"latitude": 1, "longitude": 1}},
                {"waypoint_id": "b", "role": "intermediate", "coordinate": {"latitude": 2, "longitude": 2}},
            ],
        },
        {
            "request_id": "bad-middle",
            "waypoints": [
                {"waypoint_id": "a", "role": "origin", "coordinate": {"latitude": 1, "longitude": 1}},
                {"waypoint_id": "b", "role": "destination", "coordinate": {"latitude": 2, "longitude": 2}},
                {"waypoint_id": "c", "role": "destination", "coordinate": {"latitude": 3, "longitude": 3}},
            ],
        },
        {
            "request_id": "duplicate",
            "waypoints": [
                {"waypoint_id": "same", "role": "origin", "coordinate": {"latitude": 1, "longitude": 1}},
                {"waypoint_id": "same", "role": "destination", "coordinate": {"latitude": 2, "longitude": 2}},
            ],
        },
        {
            "request_id": "invalid-role",
            "waypoints": [
                {"waypoint_id": "a", "role": "origin", "coordinate": {"latitude": 1, "longitude": 1}},
                {"waypoint_id": "b", "role": "poi", "coordinate": {"latitude": 2, "longitude": 2}},
                {"waypoint_id": "c", "role": "destination", "coordinate": {"latitude": 3, "longitude": 3}},
            ],
        },
        {
            "request_id": "extra-request-field",
            "provider_url": "https://attacker.example",
            "waypoints": request_body(2)["waypoints"],
        },
        {
            "request_id": "extra-coordinate-field",
            "waypoints": [
                {
                    **request_body(2)["waypoints"][0],
                    "coordinate": {
                        **request_body(2)["waypoints"][0]["coordinate"],
                        "provider": "custom",
                    },
                },
                request_body(2)["waypoints"][1],
            ],
        },
        {
            "request_id": "extra-waypoint-field",
            "waypoints": [
                {**request_body(2)["waypoints"][0], "instructions": "reverse"},
                request_body(2)["waypoints"][1],
            ],
        },
        {
            "request_id": "invalid-request-id!",
            "waypoints": request_body(2)["waypoints"],
        },
    ],
)
def test_request_rejects_invalid_sequence_or_unsupported_fields(body):
    with pytest.raises(ValidationError):
        MultiWaypointRouteRequest.model_validate(body)


@pytest.mark.parametrize(
    ("latitude", "longitude"),
    [
        (91, 0),
        (0, 181),
        (float("nan"), 0),
        (0, float("inf")),
        (True, 1),
        (1, False),
    ],
)
def test_request_rejects_invalid_coordinates(latitude, longitude):
    body = request_body(2)
    body["waypoints"][0]["coordinate"] = {
        "latitude": latitude,
        "longitude": longitude,
    }

    with pytest.raises(ValidationError):
        MultiWaypointRouteRequest.model_validate(body)


def test_calculate_multi_waypoint_route_preserves_order_and_returns_legs(monkeypatch):
    body = request_body()
    payload = valid_provider_payload(body)
    payload["waypoints"][1]["location"] = [106.7101, 10.7801]
    result, captured = call_with_payload(monkeypatch, payload, body)

    assert captured["url"].startswith(
        "https://router.project-osrm.org/route/v1/driving/"
    )
    assert "106.70000000,10.77000000;106.71000000,10.78000000;106.72000000,10.79000000" in captured["url"]
    assert "overview=full" in captured["url"]
    assert "geometries=geojson" in captured["url"]
    assert "steps=true" in captured["url"]
    assert "alternatives=false" in captured["url"]
    assert result.request_id == "test-request-1"
    assert result.status == "success"
    assert result.provider.name == "OSRM"
    assert result.provider.profile == "driving"
    assert result.geometry.coordinates[0] == (106.7, 10.77)
    assert result.distance_meters == 201.0
    assert result.duration_seconds == 41.0
    assert [stop.waypoint_id for stop in result.waypoints] == [
        "waypoint-0",
        "waypoint-1",
        "waypoint-2",
    ]
    assert [stop.order for stop in result.waypoints] == [0, 1, 2]
    assert result.waypoints[1].original_coordinate.longitude == pytest.approx(106.71)
    assert result.waypoints[1].snapped_coordinate.longitude == pytest.approx(106.7101)
    assert result.waypoints[1].snap_distance_meters > 0
    assert len(result.legs) == 2
    assert result.legs[0].origin_waypoint_id == "waypoint-0"
    assert result.legs[0].destination_waypoint_id == "waypoint-1"
    assert result.legs[0].geometry.coordinates[0] == pytest.approx((106.7, 10.77))
    assert result.legs[0].geometry.coordinates[1] == pytest.approx((106.71, 10.78))


def test_calculate_multi_waypoint_route_serializes_ten_points_without_reordering(monkeypatch):
    body = request_body(10)
    result, captured = call_with_payload(
        monkeypatch,
        valid_provider_payload(body),
        body,
    )
    path = captured["url"].split("/route/v1/driving/", 1)[1].split("?", 1)[0]
    expected = ";".join(
        f"{stop['coordinate']['longitude']:.8f},{stop['coordinate']['latitude']:.8f}"
        for stop in body["waypoints"]
    )

    assert path == expected
    assert len(result.legs) == 9
    assert [stop.waypoint_id for stop in result.waypoints] == [
        f"waypoint-{index}" for index in range(10)
    ]


@pytest.mark.parametrize(
    ("code", "error"),
    [
        ("NoRoute", NoRouteFoundError),
        ("NoSegment", InvalidWaypointError),
        ("InvalidQuery", RoutingProviderError),
    ],
)
def test_provider_error_codes_are_classified(monkeypatch, code, error):
    with pytest.raises(error):
        call_with_payload(monkeypatch, {"code": code, "routes": []})


@pytest.mark.parametrize(
    "mutate",
    [
        lambda payload: payload["routes"][0].update(
            geometry={"type": "Polygon", "coordinates": []}
        ),
        lambda payload: payload["routes"][0].update(distance=float("nan")),
        lambda payload: payload["routes"][0].update(duration=-1),
        lambda payload: payload["routes"][0].update(duration=float("inf")),
        lambda payload: payload["routes"][0].update(
            geometry={
                "type": "LineString",
                "coordinates": [[106.7, 10.77], [True, 10.78]],
            }
        ),
        lambda payload: payload["routes"][0].update(legs=[]),
        lambda payload: payload["routes"][0]["legs"][0].update(distance=float("inf")),
        lambda payload: payload["routes"][0]["legs"][0].pop("duration"),
        lambda payload: payload["routes"][0]["legs"][0].update(steps=[]),
        lambda payload: payload["routes"][0]["legs"][0]["steps"][0].update(
            geometry={"type": "LineString", "coordinates": [[181, 0], [1, 1]]}
        ),
        lambda payload: payload["waypoints"].pop(),
        lambda payload: payload["waypoints"][0].update(location=[181, 0]),
    ],
)
def test_malformed_provider_results_fail_closed(monkeypatch, mutate):
    payload = valid_provider_payload()
    mutate(payload)

    with pytest.raises(RoutingProviderError):
        call_with_payload(monkeypatch, payload)


def test_empty_provider_route_list_is_no_route(monkeypatch):
    with pytest.raises(NoRouteFoundError):
        call_with_payload(monkeypatch, {"code": "Ok", "routes": []})


def test_provider_waypoint_without_snap_location_is_reported_as_unavailable(monkeypatch):
    payload = valid_provider_payload()
    payload["waypoints"][1].pop("location")
    result, _ = call_with_payload(monkeypatch, payload)

    assert result.waypoints[1].snapped_coordinate is None
    assert result.waypoints[1].snap_distance_meters is None


def test_step_geometry_must_be_contiguous(monkeypatch):
    payload = valid_provider_payload()
    payload["routes"][0]["legs"][0]["steps"].append(
        {
            "geometry": {
                "type": "LineString",
                "coordinates": [[106.0, 10.0], [106.1, 10.1]],
            }
        }
    )

    with pytest.raises(RoutingProviderError, match="discontinuous"):
        call_with_payload(monkeypatch, payload)


def test_overall_metrics_must_match_provider_leg_metrics(monkeypatch):
    payload = valid_provider_payload()
    payload["routes"][0]["distance"] += 1

    with pytest.raises(RoutingProviderError, match="inconsistent"):
        call_with_payload(monkeypatch, payload)


def test_provider_timeout_http_error_and_malformed_json_are_mapped(monkeypatch):
    request = MultiWaypointRouteRequest.model_validate(request_body())

    monkeypatch.setattr(
        routing_service,
        "_open_multi_waypoint_provider_request",
        lambda provider_request: (_ for _ in ()).throw(socket.timeout("timeout")),
    )
    with pytest.raises(RoutingTimeoutError):
        calculate_multi_waypoint_route(request)

    def raise_http_error(provider_request):
        raise urllib.error.HTTPError(
            provider_request.full_url,
            503,
            "unavailable",
            hdrs=None,
            fp=None,
        )

    monkeypatch.setattr(
        routing_service,
        "_open_multi_waypoint_provider_request",
        raise_http_error,
    )
    with pytest.raises(RoutingProviderError, match="HTTP 503"):
        calculate_multi_waypoint_route(request)

    monkeypatch.setattr(
        routing_service,
        "_open_multi_waypoint_provider_request",
        lambda provider_request: FakeResponse(b"not-json"),
    )
    with pytest.raises(RoutingProviderError, match="invalid JSON"):
        calculate_multi_waypoint_route(request)


def test_provider_response_size_is_bounded(monkeypatch):
    request = MultiWaypointRouteRequest.model_validate(request_body())
    monkeypatch.setattr(routing_service, "MAX_PROVIDER_RESPONSE_BYTES", 8)
    monkeypatch.setattr(
        routing_service,
        "_open_multi_waypoint_provider_request",
        lambda provider_request: FakeResponse(b"x" * 9),
    )

    with pytest.raises(RoutingProviderError, match="size limit"):
        calculate_multi_waypoint_route(request)


def test_invalid_provider_url_fails_before_network_request(monkeypatch):
    request = MultiWaypointRouteRequest.model_validate(request_body())
    monkeypatch.setattr(cfg, "ROUTING_PROVIDER_URL", "ftp://router.example.test")
    opened = False

    def fake_open(provider_request):
        nonlocal opened
        opened = True
        return FakeResponse(b"{}")

    monkeypatch.setattr(
        routing_service,
        "_open_multi_waypoint_provider_request",
        fake_open,
    )
    with pytest.raises(RoutingProviderError, match="configuration is invalid"):
        calculate_multi_waypoint_route(request)
    assert opened is False


def test_provider_opener_disables_environment_proxy_and_redirects(monkeypatch):
    captured = {}

    class FakeOpener:
        def open(self, request, timeout):
            captured["request"] = request
            captured["timeout"] = timeout
            return "opened"

    def fake_build_opener(*handlers):
        captured["handlers"] = handlers
        return FakeOpener()

    monkeypatch.setattr(urllib.request, "build_opener", fake_build_opener)
    request = urllib.request.Request("https://router.example.test/route")

    assert routing_service._open_multi_waypoint_provider_request(request) == "opened"
    assert any(
        isinstance(handler, urllib.request.ProxyHandler)
        and handler.proxies == {}
        for handler in captured["handlers"]
    )
    assert any(
        isinstance(handler, routing_service._NoRedirectHandler)
        for handler in captured["handlers"]
    )
    assert captured["timeout"] == cfg.ROUTING_TIMEOUT_SECONDS


@pytest.mark.parametrize("timeout", [0, -1, float("nan"), 30.1, "invalid"])
def test_invalid_or_unbounded_provider_timeout_fails_closed(monkeypatch, timeout):
    monkeypatch.setattr(cfg, "ROUTING_TIMEOUT_SECONDS", timeout)
    monkeypatch.setattr(
        urllib.request,
        "build_opener",
        lambda *handlers: pytest.fail("Invalid timeout must fail before opening."),
    )

    with pytest.raises(RoutingProviderError, match="timeout configuration is invalid"):
        routing_service._open_multi_waypoint_provider_request(
            urllib.request.Request("https://router.example.test/route")
        )
