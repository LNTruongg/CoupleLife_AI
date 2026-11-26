import os
import sys

import pytest
from fastapi.testclient import TestClient
from pydantic import ValidationError

CURRENT_DIR = os.path.dirname(os.path.abspath(__file__))
AI_SERVICE_DIR = os.path.abspath(os.path.join(CURRENT_DIR, ".."))
if AI_SERVICE_DIR not in sys.path:
    sys.path.insert(0, AI_SERVICE_DIR)

from auth import get_internal_secret
from poi_discovery.route_corridor import RouteCorridor
from poi_discovery import service as discovery_service
from schemas import RoutePoiDiscoveryRequest
from server import app


def make_request(coordinates, radius=500, categories=None):
    return RoutePoiDiscoveryRequest(
        geometry={"type": "LineString", "coordinates": coordinates},
        corridor_radius_meters=radius,
        categories=categories,
    )


def poi(poi_id, longitude, latitude, **fields):
    return {
        "restaurant_id": poi_id,
        "name": f"Place {poi_id}",
        "latitude": latitude,
        "longitude": longitude,
        **fields,
    }


def test_poi_directly_on_route_has_zero_distance():
    corridor = RouteCorridor([(0.0, 0.0), (0.01, 0.0)])

    result = corridor.nearest_point((0.005, 0.0))

    assert result.distance_meters == pytest.approx(0.0, abs=1e-6)
    assert result.nearest_coordinate == pytest.approx((0.005, 0.0), abs=1e-8)
    assert result.segment_index == 0


def test_poi_near_segment_reports_geographic_distance_and_nearest_point():
    corridor = RouteCorridor([(0.0, 0.0), (0.01, 0.0)])

    result = corridor.nearest_point((0.005, 0.0005))

    assert result.distance_meters == pytest.approx(55.6, abs=0.2)
    assert result.nearest_coordinate == pytest.approx((0.005, 0.0), abs=1e-7)


def test_longitude_distance_scales_with_latitude():
    corridor = RouteCorridor([(0.0, 60.0), (0.0, 60.1)])

    result = corridor.nearest_point((0.01, 60.05))

    assert result.distance_meters == pytest.approx(556.0, abs=2.0)


def test_poi_before_segment_start_uses_nearest_endpoint():
    corridor = RouteCorridor([(0.0, 0.0), (0.01, 0.0)])

    result = corridor.nearest_point((-0.001, 0.0))

    assert result.distance_meters == pytest.approx(111.2, abs=0.3)
    assert result.nearest_coordinate == pytest.approx((0.0, 0.0), abs=1e-8)
    assert result.segment_index == 0


def test_multisegment_route_uses_intermediate_segment():
    corridor = RouteCorridor([(0.0, 0.0), (0.01, 0.0), (0.01, 0.01)])

    result = corridor.nearest_point((0.0105, 0.005))

    assert result.segment_index == 1
    assert result.nearest_coordinate == pytest.approx((0.01, 0.005), abs=1e-7)
    assert result.distance_meters == pytest.approx(55.6, abs=0.2)


def test_bent_route_selects_nearest_later_segment():
    corridor = RouteCorridor(
        [(0.0, 0.0), (0.01, 0.0), (0.01, 0.01), (0.02, 0.01)]
    )

    result = corridor.nearest_point((0.015, 0.0105))

    assert result.segment_index == 2
    assert result.nearest_coordinate == pytest.approx((0.015, 0.01), abs=1e-7)


@pytest.mark.parametrize(
    "coordinate",
    [(181.0, 0.0), (0.0, 91.0), (float("nan"), 0.0), ("bad", 0.0)],
)
def test_route_corridor_rejects_invalid_coordinates(coordinate):
    with pytest.raises(ValueError):
        RouteCorridor([(0.0, 0.0), coordinate])


def test_route_request_rejects_invalid_geojson_coordinates():
    with pytest.raises(ValidationError):
        make_request([(0.0, 0.0), (181.0, 0.0)])


def test_discovery_skips_invalid_and_missing_poi_coordinates():
    request = make_request([(0.0, 0.0), (0.01, 0.0)])
    dataset = {
        "missing": {"restaurant_id": "missing", "name": "No coordinates"},
        "invalid": poi("invalid", 181.0, 0.0),
        "inside": poi("inside", 0.005, 0.0001),
    }

    response = discovery_service.discover_route_pois(request, dataset)

    assert [candidate.poi_id for candidate in response.candidates] == ["inside"]


def test_empty_dataset_returns_empty_candidates():
    response = discovery_service.discover_route_pois(
        make_request([(0.0, 0.0), (0.01, 0.0)]),
        {},
    )

    assert response.candidates == []
    assert response.candidate_count == 0


def test_corridor_radius_controls_inclusion_and_candidates_are_sorted():
    route = [(0.0, 0.0), (0.01, 0.0)]
    dataset = {
        "farther": poi("farther", 0.008, 0.001),
        "closer": poi("closer", 0.002, 0.0002),
    }

    narrow = discovery_service.discover_route_pois(make_request(route, radius=10), dataset)
    wide = discovery_service.discover_route_pois(make_request(route, radius=150), dataset)

    assert narrow.candidate_count == 0
    assert [candidate.poi_id for candidate in wide.candidates] == ["closer", "farther"]
    assert wide.corridor_radius_meters == 150


def test_duplicate_pois_are_returned_once_and_optional_fields_are_null():
    request = make_request([(0.0, 0.0), (0.01, 0.0)])
    dataset = {
        "copy-a": poi("same", 0.005, 0.0001, category="Café/Dessert", price_min=None),
        "copy-b": poi(
            "same",
            0.005,
            0.0002,
            category="Café/Dessert",
            address="Main Street",
            price_min=50000,
            community_stars=4.5,
            review_count=20,
            opening_hours="10:00-22:00",
        ),
    }

    response = discovery_service.discover_route_pois(request, dataset)

    assert response.candidate_count == 1
    candidate = response.candidates[0]
    assert candidate.category == "Café/Dessert"
    assert candidate.address is None
    assert candidate.price_min is None
    assert candidate.community_stars is None
    assert candidate.opening_hours is None


def test_category_filter_is_case_and_accent_insensitive():
    request = make_request(
        [(0.0, 0.0), (0.01, 0.0)],
        categories=["cafe"],
    )
    dataset = {
        "cafe": poi("cafe", 0.005, 0.0, category="Café/Dessert"),
        "restaurant": poi("restaurant", 0.005, 0.0, category="Nhà hàng"),
    }

    response = discovery_service.discover_route_pois(request, dataset)

    assert [candidate.poi_id for candidate in response.candidates] == ["cafe"]


def test_endpoint_uses_existing_metadata_loader_and_internal_auth(monkeypatch):
    client = TestClient(app)
    request_body = {
        "geometry": {"type": "LineString", "coordinates": [[0.0, 0.0], [0.01, 0.0]]},
        "corridor_radius_meters": 100,
    }
    dataset = {
        "sample": poi(
            "sample",
            0.005,
            0.0001,
            category="Cafe",
            address="Main Street",
            district="District 1",
            price_min=50000,
            price_max=100000,
            price_mid=75000,
            community_stars=4.5,
            review_count=20,
            opening_hours="10:00-22:00",
        )
    }
    monkeypatch.setattr(discovery_service, "load_restaurant_metadata", lambda: dataset)

    denied = client.post("/api/internal/route-pois", json=request_body)
    response = client.post(
        "/api/internal/route-pois",
        json=request_body,
        headers={"X-Internal-Token": get_internal_secret()},
    )

    assert denied.status_code == 403
    assert response.status_code == 200
    body = response.json()
    assert body["candidate_count"] == 1
    candidate = body["candidates"][0]
    assert candidate["poi_id"] == "sample"
    assert candidate["category"] == "Cafe"
    assert candidate["address"] == "Main Street"
    assert candidate["price_min"] == 50000
    assert candidate["community_stars"] == 4.5
    assert candidate["opening_hours"] == "10:00-22:00"
