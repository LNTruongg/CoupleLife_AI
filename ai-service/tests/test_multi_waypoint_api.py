import pytest
from fastapi.testclient import TestClient

import server
from routing_service import (
    InvalidWaypointError,
    NoRouteFoundError,
    RoutingProviderError,
    RoutingTimeoutError,
)
from schemas import (
    MultiWaypointCoordinate,
    MultiWaypointGeoJSONLineString,
    MultiWaypointRouteLeg,
    MultiWaypointRouteResponse,
    MultiWaypointResultStop,
)


def request_body():
    return {
        "request_id": "api-test-1",
        "waypoints": [
            {
                "waypoint_id": "origin",
                "role": "origin",
                "coordinate": {"latitude": 10.77, "longitude": 106.70},
            },
            {
                "waypoint_id": "poi-1",
                "role": "intermediate",
                "coordinate": {"latitude": 10.78, "longitude": 106.71},
            },
            {
                "waypoint_id": "destination",
                "role": "destination",
                "coordinate": {"latitude": 10.79, "longitude": 106.72},
            },
        ],
    }


def valid_response():
    first = MultiWaypointCoordinate(latitude=10.77, longitude=106.70)
    middle = MultiWaypointCoordinate(latitude=10.78, longitude=106.71)
    last = MultiWaypointCoordinate(latitude=10.79, longitude=106.72)
    return MultiWaypointRouteResponse(
        request_id="api-test-1",
        geometry=MultiWaypointGeoJSONLineString(
            type="LineString",
            coordinates=[
                [106.70, 10.77],
                [106.71, 10.78],
                [106.72, 10.79],
            ],
        ),
        distance_meters=200,
        duration_seconds=40,
        waypoints=[
            MultiWaypointResultStop(
                waypoint_id="origin",
                role="origin",
                order=0,
                original_coordinate=first,
                snapped_coordinate=first,
                snap_distance_meters=0,
            ),
            MultiWaypointResultStop(
                waypoint_id="poi-1",
                role="intermediate",
                order=1,
                original_coordinate=middle,
                snapped_coordinate=middle,
                snap_distance_meters=0,
            ),
            MultiWaypointResultStop(
                waypoint_id="destination",
                role="destination",
                order=2,
                original_coordinate=last,
                snapped_coordinate=last,
                snap_distance_meters=0,
            ),
        ],
        legs=[
            MultiWaypointRouteLeg(
                leg_index=0,
                origin_waypoint_id="origin",
                destination_waypoint_id="poi-1",
                geometry=MultiWaypointGeoJSONLineString(
                    type="LineString",
                    coordinates=[[106.70, 10.77], [106.71, 10.78]],
                ),
                distance_meters=100,
                duration_seconds=20,
            ),
            MultiWaypointRouteLeg(
                leg_index=1,
                origin_waypoint_id="poi-1",
                destination_waypoint_id="destination",
                geometry=MultiWaypointGeoJSONLineString(
                    type="LineString",
                    coordinates=[[106.71, 10.78], [106.72, 10.79]],
                ),
                distance_meters=100,
                duration_seconds=20,
            ),
        ],
    )


@pytest.fixture
def client():
    return TestClient(server.app)


def test_multi_waypoint_endpoint_requires_internal_token_and_returns_contract(
    client,
    monkeypatch,
):
    monkeypatch.setenv("INTERNAL_API_SECRET", "multi-waypoint-test-secret")
    monkeypatch.setattr(
        server,
        "calculate_multi_waypoint_route",
        lambda request: valid_response(),
    )

    denied = client.post(
        "/api/internal/route-multi-waypoint",
        json=request_body(),
    )
    accepted = client.post(
        "/api/internal/route-multi-waypoint",
        json=request_body(),
        headers={"X-Internal-Token": "multi-waypoint-test-secret"},
    )

    assert denied.status_code == 403
    assert accepted.status_code == 200
    assert accepted.json()["request_id"] == "api-test-1"
    assert len(accepted.json()["legs"]) == 2
    assert "multi-waypoint-test-secret" not in accepted.text


def test_multi_waypoint_endpoint_fails_closed_when_internal_secret_is_missing(
    client,
    monkeypatch,
):
    monkeypatch.delenv("INTERNAL_API_SECRET", raising=False)

    response = client.post(
        "/api/internal/route-multi-waypoint",
        json=request_body(),
    )

    assert response.status_code == 503
    assert "INTERNAL_API_SECRET" not in response.text


def test_multi_waypoint_endpoint_rejects_invalid_request_before_routing(
    client,
    monkeypatch,
):
    monkeypatch.setenv("INTERNAL_API_SECRET", "multi-waypoint-test-secret")
    monkeypatch.setattr(
        server,
        "calculate_multi_waypoint_route",
        lambda request: pytest.fail("Invalid requests must not reach routing."),
    )
    body = request_body()
    body["waypoints"].reverse()

    response = client.post(
        "/api/internal/route-multi-waypoint",
        json=body,
        headers={"X-Internal-Token": "multi-waypoint-test-secret"},
    )

    assert response.status_code == 422
    assert "multi-waypoint-test-secret" not in response.text


@pytest.mark.parametrize(
    ("error", "expected_status"),
    [
        (NoRouteFoundError("no route"), 404),
        (InvalidWaypointError("cannot snap"), 422),
        (RoutingTimeoutError("timeout"), 504),
        (
            RoutingProviderError(
                "provider failed at https://user:private@example.test"
            ),
            502,
        ),
    ],
)
def test_multi_waypoint_endpoint_maps_routing_errors_without_provider_details(
    client,
    monkeypatch,
    error,
    expected_status,
):
    monkeypatch.setenv("INTERNAL_API_SECRET", "multi-waypoint-test-secret")

    def fail(request):
        raise error

    monkeypatch.setattr(server, "calculate_multi_waypoint_route", fail)
    response = client.post(
        "/api/internal/route-multi-waypoint",
        json=request_body(),
        headers={"X-Internal-Token": "multi-waypoint-test-secret"},
    )

    assert response.status_code == expected_status
    assert "private" not in response.text
    assert "example.test" not in response.text
    assert "multi-waypoint-test-secret" not in response.text
