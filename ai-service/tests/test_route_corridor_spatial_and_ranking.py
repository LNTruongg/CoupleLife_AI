"""Comprehensive spatial correctness & ranking tests for route-corridor POI discovery.

Covers all requirements from Task 2.8.10 / Spatial Filtering & Ranking Improvements:
- Spatial Correctness (12 scenarios)
- Ranking Correctness (9 scenarios)
"""

import math
import os
import sys

import pytest

CURRENT_DIR = os.path.dirname(os.path.abspath(__file__))
AI_SERVICE_DIR = os.path.abspath(os.path.join(CURRENT_DIR, ".."))
if AI_SERVICE_DIR not in sys.path:
    sys.path.insert(0, AI_SERVICE_DIR)

import config as cfg
from poi_discovery.route_corridor import EARTH_RADIUS_METERS, RouteCorridor
from poi_discovery.ranking import rank_route_pois
from poi_discovery import service as discovery_service
from schemas import (
    RoutePoiCandidate,
    RoutePoiDiscoveryRequest,
    RoutePoiDiscoveryResponse,
)


def _meters_to_degrees_latitude(meters: float) -> float:
    return math.degrees(meters / EARTH_RADIUS_METERS)


def _meters_to_degrees_longitude(meters: float, latitude_degrees: float) -> float:
    cos_lat = math.cos(math.radians(latitude_degrees))
    return math.degrees(meters / (EARTH_RADIUS_METERS * cos_lat))


def make_request(coordinates, radius=1500.0, categories=None, preferred_categories=None, preference_query=None, limit=None):
    return RoutePoiDiscoveryRequest(
        geometry={"type": "LineString", "coordinates": coordinates},
        corridor_radius_meters=radius,
        categories=categories,
        preferred_categories=preferred_categories,
        preference_query=preference_query,
        limit=limit,
    )


def make_poi(poi_id, longitude, latitude, name=None, category="Quán ăn", **fields):
    return {
        "restaurant_id": poi_id,
        "name": name or f"Place {poi_id}",
        "latitude": latitude,
        "longitude": longitude,
        "category": category,
        **fields,
    }


# =========================================================================
# SPATIAL CORRECTNESS (12 Scenarios)
# =========================================================================

def test_1_poi_exactly_on_route():
    """1. POI exactly on the route has distance approx 0 and is included."""
    route = [[106.6980, 10.7816], [106.7044, 10.7716]]
    # Pick a point exactly halfway along the segment
    mid_lon = (106.6980 + 106.7044) / 2.0
    mid_lat = (10.7816 + 10.7716) / 2.0
    dataset = {"on_route": make_poi("on_route", mid_lon, mid_lat)}

    response = discovery_service.discover_route_pois(make_request(route, radius=1500.0), dataset)

    assert response.candidate_count == 1
    candidate = response.candidates[0]
    assert candidate.poi_id == "on_route"
    assert candidate.distance_to_route_meters == pytest.approx(0.0, abs=0.01)


def test_2_poi_100_meters_from_route():
    """2. POI 100 meters from route is included and distance is accurate."""
    route = [[106.0, 10.0], [106.1, 10.0]]
    d_lat = _meters_to_degrees_latitude(100.0)
    dataset = {"p100": make_poi("p100", 106.05, 10.0 + d_lat)}

    response = discovery_service.discover_route_pois(make_request(route, radius=1500.0), dataset)

    assert response.candidate_count == 1
    assert response.candidates[0].distance_to_route_meters == pytest.approx(100.0, abs=1.0)


def test_3_poi_750_meters_from_route():
    """3. POI 750 meters from route is included."""
    route = [[106.0, 10.0], [106.1, 10.0]]
    d_lat = _meters_to_degrees_latitude(750.0)
    dataset = {"p750": make_poi("p750", 106.05, 10.0 + d_lat)}

    response = discovery_service.discover_route_pois(make_request(route, radius=1500.0), dataset)

    assert response.candidate_count == 1
    assert response.candidates[0].distance_to_route_meters == pytest.approx(750.0, abs=2.0)


def test_4_poi_1499_meters_from_route():
    """4. POI 1,499 meters from route is within the 1,500m corridor and included."""
    route = [[106.0, 10.0], [106.1, 10.0]]
    d_lat = _meters_to_degrees_latitude(1499.0)
    dataset = {"p1499": make_poi("p1499", 106.05, 10.0 + d_lat)}

    response = discovery_service.discover_route_pois(make_request(route, radius=1500.0), dataset)

    assert response.candidate_count == 1
    assert response.candidates[0].distance_to_route_meters == pytest.approx(1499.0, abs=2.0)
    assert response.candidates[0].distance_to_route_meters < 1500.0


def test_5_poi_1500_meters_boundary_behavior():
    """5. POI 1,500 meters from route meets the inclusive boundary (<= 1500.0m)."""
    route = [[106.0, 10.0], [106.1, 10.0]]
    d_lat = _meters_to_degrees_latitude(1500.0)
    dataset = {"p1500": make_poi("p1500", 106.05, 10.0 + d_lat)}

    response = discovery_service.discover_route_pois(make_request(route, radius=1500.0), dataset)

    assert response.candidate_count == 1
    assert response.candidates[0].distance_to_route_meters <= 1500.0 + 1e-4


def test_6_poi_1501_meters_must_be_excluded():
    """6. POI 1,501 meters from route MUST be strictly excluded from the 1,500m corridor."""
    route = [[106.0, 10.0], [106.1, 10.0]]
    d_lat = _meters_to_degrees_latitude(1501.0)
    dataset = {
        "p1501": make_poi("p1501", 106.05, 10.0 + d_lat),
        "inside": make_poi("inside", 106.05, 10.0),
    }

    response = discovery_service.discover_route_pois(make_request(route, radius=1500.0), dataset)

    candidate_ids = [c.poi_id for c in response.candidates]
    assert "inside" in candidate_ids
    assert "p1501" not in candidate_ids
    assert response.candidate_count == 1


def test_7_poi_near_middle_of_multisegment_route():
    """7. POI near the middle segment of a multi-segment route correctly identifies segment and distance."""
    route = [
        [106.00, 10.00],
        [106.02, 10.00],
        [106.04, 10.01],
        [106.06, 10.01],
    ]
    # Place POI near segment 1 (from 106.02 to 106.04)
    dataset = {"mid": make_poi("mid", 106.03, 10.005 + _meters_to_degrees_latitude(50.0))}

    response = discovery_service.discover_route_pois(make_request(route, radius=1500.0), dataset)

    assert response.candidate_count == 1
    candidate = response.candidates[0]
    assert candidate.poi_id == "mid"
    assert candidate.nearest_segment_index == 1
    # Perpendicular distance to the slanted segment from (106.02, 10.00) to (106.04, 10.01)
    assert candidate.distance_to_route_meters == pytest.approx(44.56, abs=1.0)


def test_8_poi_near_bend():
    """8. POI near a bend projects correctly to the turn vertex or surrounding segments."""
    # 90-degree bend: East then North
    route = [
        [106.00, 10.00],
        [106.02, 10.00],
        [106.02, 10.02],
    ]
    # Place POI diagonally off the bend vertex
    d_lat = _meters_to_degrees_latitude(100.0)
    d_lon = _meters_to_degrees_longitude(100.0, 10.0)
    dataset = {"bend_poi": make_poi("bend_poi", 106.02 + d_lon, 10.00 - d_lat)}

    response = discovery_service.discover_route_pois(make_request(route, radius=1500.0), dataset)

    assert response.candidate_count == 1
    candidate = response.candidates[0]
    assert candidate.distance_to_route_meters == pytest.approx(math.sqrt(100**2 + 100**2), abs=3.0)


def test_9_poi_near_endpoint():
    """9. POI past the destination endpoint projects to the final endpoint."""
    route = [[106.00, 10.00], [106.02, 10.00]]
    d_lon = _meters_to_degrees_longitude(150.0, 10.0)
    dataset = {"past_end": make_poi("past_end", 106.02 + d_lon, 10.00)}

    response = discovery_service.discover_route_pois(make_request(route, radius=1500.0), dataset)

    assert response.candidate_count == 1
    candidate = response.candidates[0]
    assert candidate.nearest_segment_index == 0
    assert candidate.distance_to_route_meters == pytest.approx(150.0, abs=2.0)
    assert candidate.nearest_route_coordinate[0] == pytest.approx(106.02, abs=1e-5)
    assert candidate.nearest_route_coordinate[1] == pytest.approx(10.00, abs=1e-5)


def test_10_poi_close_to_ab_straight_line_but_far_from_road_route():
    """10. POI close to the A-B straight line but far from the actual road detour MUST be excluded."""
    # Road takes a large U-shaped detour North to avoid a barrier
    # Straight line from A (106.00, 10.00) to B (106.04, 10.00) runs along lat 10.00
    # Actual road runs: (106.00, 10.00) -> (106.00, 10.04) -> (106.04, 10.04) -> (106.04, 10.00)
    route = [
        [106.00, 10.00],
        [106.00, 10.04],
        [106.04, 10.04],
        [106.04, 10.00],
    ]
    # POI is at (106.02, 10.00) - exactly on the straight line A-B (distance to straight line = 0m)
    # But distance to road route is min(dist to (106.00, 10.00), dist to (106.04, 10.00), dist to lat 10.04)
    # The nearest route point is (106.00, 10.00) or (106.04, 10.00), which is ~2,190 meters away!
    dataset = {
        "on_straight_line": make_poi("on_straight_line", 106.02, 10.00),
        "on_actual_road": make_poi("on_actual_road", 106.02, 10.04),
    }

    response = discovery_service.discover_route_pois(make_request(route, radius=1500.0), dataset)

    ids = [c.poi_id for c in response.candidates]
    assert "on_actual_road" in ids
    assert "on_straight_line" not in ids, (
        "POI on the straight A-B line but >1.5km from actual road geometry must be excluded!"
    )
    assert response.candidate_count == 1


def test_11_invalid_coordinates():
    """11. Records with missing, non-numeric, or out-of-range coordinates are skipped."""
    route = [[106.0, 10.0], [106.1, 10.0]]
    dataset = {
        "valid": make_poi("valid", 106.05, 10.0),
        "lat_too_high": make_poi("lat_too_high", 106.05, 95.0),
        "lon_too_low": make_poi("lon_too_low", -185.0, 10.0),
        "nan_coords": make_poi("nan_coords", float("nan"), 10.0),
        "missing_coords": {"restaurant_id": "missing_coords", "name": "No GPS"},
        "string_coords": make_poi("string_coords", "not_a_number", 10.0),
    }

    response = discovery_service.discover_route_pois(make_request(route, radius=1500.0), dataset)

    assert response.candidate_count == 1
    assert response.candidates[0].poi_id == "valid"


def test_12_duplicate_pois():
    """12. Duplicate POIs are deduplicated and the closest entry is retained."""
    route = [[106.0, 10.0], [106.1, 10.0]]
    dataset = {
        "dup_far": make_poi("same_id", 106.05, 10.0 + _meters_to_degrees_latitude(500.0)),
        "dup_near": make_poi("same_id", 106.05, 10.0 + _meters_to_degrees_latitude(50.0)),
    }

    response = discovery_service.discover_route_pois(make_request(route, radius=1500.0), dataset)

    assert response.candidate_count == 1
    assert response.candidates[0].poi_id == "same_id"
    assert response.candidates[0].distance_to_route_meters == pytest.approx(50.0, abs=1.0)


# =========================================================================
# RANKING CORRECTNESS (9 Scenarios)
# =========================================================================

def test_ranking_1_two_equally_relevant_pois_different_distances():
    """1. Two otherwise identical POIs at different route distances: closer POI ranks higher."""
    route = [[106.0, 10.0], [106.1, 10.0]]
    dataset = {
        "near": make_poi("near", 106.05, 10.0 + _meters_to_degrees_latitude(50.0), category="Cafe", community_stars=4.5),
        "far": make_poi("far", 106.05, 10.0 + _meters_to_degrees_latitude(800.0), category="Cafe", community_stars=4.5),
    }

    response = discovery_service.discover_and_rank_route_pois(make_request(route, radius=1500.0), dataset)

    assert [c.poi_id for c in response.candidates] == ["near", "far"]
    assert response.candidates[0].ranking_score > response.candidates[1].ranking_score
    assert "near_route" in response.candidates[0].reason_tags


def test_ranking_2_highly_semantically_relevant_poi_outside_corridor():
    """2. A highly semantically relevant POI outside the corridor is strictly excluded."""
    route = [[106.0, 10.0], [106.1, 10.0]]
    dataset = {
        "inside_near": make_poi("inside_near", 106.05, 10.0 + _meters_to_degrees_latitude(100.0)),
        "outside_fringe": make_poi("outside_fringe", 106.05, 10.0 + _meters_to_degrees_latitude(1600.0)),
    }
    # Mock semantic scores: outside place has perfect 1.0 match
    mock_semantic = {"inside_near": 0.2, "outside_fringe": 1.0}

    # Verify discovery excludes outside_fringe
    discovery = discovery_service.discover_route_pois(make_request(route, radius=1500.0), dataset)
    assert [c.poi_id for c in discovery.candidates] == ["inside_near"]

    # Verify ranking cannot reintroduce outside_fringe
    ranked, _ = rank_route_pois(discovery.candidates, make_request(route, radius=1500.0), semantic_scores=mock_semantic)
    assert [c.poi_id for c in ranked] == ["inside_near"]


def test_ranking_3_semantically_relevant_poi_inside_corridor():
    """3. Inside the corridor, high semantic relevance appropriately influences ranking between reasonable distances."""
    route = [[106.0, 10.0], [106.1, 10.0]]
    dataset = {
        "close_generic": make_poi("close_generic", 106.05, 10.0 + _meters_to_degrees_latitude(100.0), category="Restaurant"),
        "moderate_romantic": make_poi("moderate_romantic", 106.05, 10.0 + _meters_to_degrees_latitude(250.0), category="Restaurant"),
    }
    mock_semantic = {"close_generic": 0.1, "moderate_romantic": 0.95}

    discovery = discovery_service.discover_route_pois(make_request(route, radius=1500.0), dataset)
    ranked, metadata = rank_route_pois(
        discovery.candidates,
        make_request(route, radius=1500.0, preference_query="romantic dinner"),
        semantic_scores=mock_semantic,
    )

    assert ranked[0].poi_id == "moderate_romantic"
    assert "matches_preference_query" in ranked[0].reason_tags
    assert metadata.personalization_available is True


def test_ranking_4_no_preference_query():
    """4. No preference query ranks cleanly based on route proximity, quality, progress, and data confidence."""
    route = [[106.0, 10.0], [106.1, 10.0]]
    dataset = {
        "p1": make_poi("p1", 106.02, 10.0 + _meters_to_degrees_latitude(50.0), community_stars=4.0),
        "p2": make_poi("p2", 106.08, 10.0 + _meters_to_degrees_latitude(200.0), community_stars=4.5),
    }

    response = discovery_service.discover_and_rank_route_pois(
        make_request(route, radius=1500.0, preference_query=None), dataset
    )

    assert response.candidate_count == 2
    assert response.ranking.personalization_available is False
    assert response.candidates[0].score_breakdown["preference_relevance"] is None
    assert all(c.ranking_score > 0 for c in response.candidates)


def test_ranking_5_empty_candidate_list():
    """5. Empty candidate list returns empty result set and 0 count."""
    route = [[106.0, 10.0], [106.1, 10.0]]
    response = discovery_service.discover_and_rank_route_pois(make_request(route, radius=1500.0), {})

    assert response.candidates == []
    assert response.candidate_count == 0


def test_ranking_6_sparse_candidate_list():
    """6. Sparse candidate list (1 POI) returns the single candidate with rank 1."""
    route = [[106.0, 10.0], [106.1, 10.0]]
    dataset = {"solo": make_poi("solo", 106.05, 10.0)}

    response = discovery_service.discover_and_rank_route_pois(make_request(route, radius=1500.0), dataset)

    assert response.candidate_count == 1
    assert response.candidates[0].poi_id == "solo"
    assert response.candidates[0].rank == 1


def test_ranking_7_candidates_clustered_in_one_geographic_area():
    """7. Candidates clustered in one area are handled with correct route progress and stable ranking."""
    # Real HCMC route: Diamond Plaza -> Bitexco
    route = [
        [106.6980, 10.7816],
        [106.6995, 10.7790],
        [106.7020, 10.7750],
        [106.7044, 10.7716],
    ]
    # Cluster 3 cafes near Diamond Plaza
    dataset = {
        "cluster_1": make_poi("cluster_1", 106.6981, 10.7815, name="Cafe A"),
        "cluster_2": make_poi("cluster_2", 106.6982, 10.7814, name="Cafe B"),
        "cluster_3": make_poi("cluster_3", 106.6983, 10.7813, name="Cafe C"),
    }

    response = discovery_service.discover_and_rank_route_pois(make_request(route, radius=1500.0), dataset)

    assert response.candidate_count == 3
    # All route_progress must be finite valid numbers in [0, 1]
    for c in response.candidates:
        assert c.route_progress is not None
        assert 0.0 <= c.route_progress <= 1.0


def test_ranking_8_multiple_categories():
    """8. Multiple categories in candidates trigger category diversity signals."""
    route = [[106.0, 10.0], [106.1, 10.0]]
    dataset = {
        "c1": make_poi("c1", 106.03, 10.0, category="Café/Dessert"),
        "c2": make_poi("c2", 106.05, 10.0, category="Quán ăn"),
        "c3": make_poi("c3", 106.07, 10.0, category="Nhà hàng"),
    }

    response = discovery_service.discover_and_rank_route_pois(make_request(route, radius=1500.0), dataset)

    assert response.candidate_count == 3
    categories_returned = {c.category for c in response.candidates}
    assert categories_returned == {"Café/Dessert", "Quán ăn", "Nhà hàng"}


def test_ranking_9_deterministic_ranking_for_identical_inputs():
    """9. Ranking identical candidate lists produces identical ranks and scores."""
    route = [[106.0, 10.0], [106.1, 10.0]]
    dataset = {
        "p1": make_poi("p1", 106.03, 10.0 + _meters_to_degrees_latitude(100.0), community_stars=4.2),
        "p2": make_poi("p2", 106.05, 10.0 + _meters_to_degrees_latitude(150.0), community_stars=4.8),
        "p3": make_poi("p3", 106.07, 10.0 + _meters_to_degrees_latitude(50.0), community_stars=3.9),
    }

    run_1 = discovery_service.discover_and_rank_route_pois(make_request(route, radius=1500.0), dataset)
    run_2 = discovery_service.discover_and_rank_route_pois(make_request(route, radius=1500.0), dataset)

    order_1 = [(c.poi_id, c.rank, c.ranking_score) for c in run_1.candidates]
    order_2 = [(c.poi_id, c.rank, c.ranking_score) for c in run_2.candidates]
    assert order_1 == order_2
