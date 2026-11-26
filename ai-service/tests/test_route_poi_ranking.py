import os
import sys

import pytest
import pandas as pd
from fastapi.testclient import TestClient
from pydantic import ValidationError

CURRENT_DIR = os.path.dirname(os.path.abspath(__file__))
AI_SERVICE_DIR = os.path.abspath(os.path.join(CURRENT_DIR, ".."))
if AI_SERVICE_DIR not in sys.path:
    sys.path.insert(0, AI_SERVICE_DIR)

import config as cfg
import semantic
from auth import get_internal_secret
from poi_discovery.ranking import (
    _category_relevance,
    _intent_relevance,
    rank_route_pois,
)
from poi_discovery import service as discovery_service
from schemas import (
    RoutePoiCandidate,
    RoutePoiDiscoveryRequest,
    RoutePoiDiscoveryResponse,
)
from server import app


STRAIGHT_ROUTE = [(0.0, 0.0), (0.01, 0.0)]


def make_request(
    coordinates=STRAIGHT_ROUTE,
    radius=100.0,
    preferred_categories=None,
    preference_query=None,
):
    return RoutePoiDiscoveryRequest(
        geometry={"type": "LineString", "coordinates": coordinates},
        corridor_radius_meters=radius,
        preferred_categories=preferred_categories,
        preference_query=preference_query,
    )


def poi(
    poi_id,
    *,
    category="Cafe",
    distance=10.0,
    route_coordinate=(0.002, 0.0),
    segment=0,
    stars=4.0,
    reviews=20,
    couple_score=0.7,
    **fields,
):
    return RoutePoiCandidate(
        poi_id=poi_id,
        name=f"Place {poi_id}",
        category=category,
        address="12 Example Street",
        district="District 1",
        latitude=0.0,
        longitude=0.002,
        community_stars=stars,
        review_count=reviews,
        couple_score=couple_score,
        price_min=50000,
        price_max=100000,
        opening_hours="10:00-22:00",
        distance_to_route_meters=distance,
        nearest_route_coordinate=route_coordinate,
        nearest_segment_index=segment,
        **fields,
    )


def rank(candidates, request=None, semantic_scores=None):
    return rank_route_pois(
        candidates,
        request or make_request(),
        semantic_scores=semantic_scores,
    )


def test_ranks_multiple_candidates_and_prefers_poi_nearer_the_route():
    candidates, _ = rank([
        poi("far", distance=80.0),
        poi("near", distance=10.0),
    ])

    assert [candidate.poi_id for candidate in candidates] == ["near", "far"]
    assert candidates[0].ranking_score > candidates[1].ranking_score
    assert "near_route" in candidates[0].reason_tags


def test_preferred_category_changes_ranking_and_emits_matching_reason():
    candidates, metadata = rank(
        [
            poi("restaurant", category="Restaurant"),
            poi("cafe", category="Cafe"),
        ],
        make_request(preferred_categories=["Café"]),
    )

    assert [candidate.poi_id for candidate in candidates] == ["cafe", "restaurant"]
    assert metadata.personalization_available is True
    assert "preferred_categories" in metadata.preference_signals
    assert "matches_preferred_category" in candidates[0].reason_tags


@pytest.mark.parametrize(
    ("activity", "category", "expected"),
    [
        ("shopping", "Shopping mall", 4 / 5),
        ("chill", "Shopping mall", 5 / 5),
        ("walking", "Shopping mall", 5 / 5),
        ("chill", "Park", 4 / 5),
        ("walking", "Park", 4 / 5),
        ("chill", "Museum", 5 / 5),
        ("walking", "Museum", 5 / 5),
        ("sightseeing", "Museum", 5 / 5),
        ("chill", "Historical attraction", 5 / 5),
        ("walking", "Zoo", 5 / 5),
    ],
)
def test_requested_activity_uses_configured_category_relevance(activity, category, expected):
    assert _intent_relevance(category, [], activity) == pytest.approx(expected)


def test_category_preferences_use_the_existing_canonical_mapping():
    assert _category_relevance("Restaurant", ["food"]) == pytest.approx(1.0)
    assert _category_relevance("Food", ["restaurant"]) == pytest.approx(1.0)
    assert _category_relevance("Park", ["restaurant"]) == pytest.approx(0.0)


def test_activity_relevance_is_used_by_the_existing_preference_signal():
    candidates, _ = rank(
        [poi("park", category="Park"), poi("restaurant", category="Restaurant")],
        make_request(preference_query="walking"),
    )
    assert candidates[0].poi_id == "park"
    assert candidates[0].score_breakdown["preference_relevance"] == pytest.approx(0.8)
    assert "matches_requested_activity" in candidates[0].reason_tags


def test_unconfigured_activity_category_pair_has_no_bonus():
    assert _intent_relevance("Restaurant", [], "sightseeing") == pytest.approx(0.0)


def test_unknown_activity_does_not_crash_or_personalize():
    candidates, metadata = rank(
        [poi("park", category="Park")],
        make_request(preference_query="sketching"),
    )
    assert candidates[0].score_breakdown["preference_relevance"] is None
    assert metadata.personalization_available is False


def test_existing_semantic_scores_can_personalize_without_a_paid_provider():
    candidates, metadata = rank(
        [
            poi("quiet", category="Restaurant"),
            poi("generic", category="Restaurant"),
        ],
        make_request(preference_query="quiet cafe"),
        semantic_scores={"quiet": 0.9, "generic": 0.2},
    )

    assert candidates[0].poi_id == "quiet"
    assert "semantic_query" in metadata.preference_signals
    assert "matches_preference_query" in candidates[0].reason_tags


def test_missing_preferences_are_explicit_and_do_not_create_personalized_scores():
    candidates, metadata = rank([poi("neutral")])

    assert metadata.personalization_available is False
    assert metadata.preference_signals == []
    assert candidates[0].score_breakdown["preference_relevance"] is None


def test_missing_rating_data_uses_existing_quality_or_neutral_prior():
    candidates, _ = rank(
        [
            poi("existing-quality", stars=None, reviews=0, couple_score=0.72),
            poi("no-quality-data", stars=None, reviews=None, couple_score=None),
        ]
    )
    by_id = {candidate.poi_id: candidate for candidate in candidates}

    assert by_id["existing-quality"].score_breakdown["poi_quality"] == pytest.approx(0.72)
    assert by_id["existing-quality"].quality_source == "couple_score"
    assert by_id["no-quality-data"].score_breakdown["poi_quality"] == pytest.approx(
        cfg.ROUTE_POI_NEUTRAL_QUALITY_SCORE
    )
    assert by_id["no-quality-data"].quality_source == "neutral_prior"
    assert "high_rated" not in by_id["no-quality-data"].reason_tags


def test_bayesian_rating_uses_review_count_only_as_reliability():
    candidates, _ = rank([
        poi("few-reviews", stars=5.0, reviews=1),
        poi("many-reviews", stars=4.5, reviews=100),
    ])
    by_id = {candidate.poi_id: candidate for candidate in candidates}

    assert by_id["many-reviews"].score_breakdown["poi_quality"] > by_id["few-reviews"].score_breakdown["poi_quality"]
    assert by_id["many-reviews"].quality_source == "bayesian_rating"


def test_invalid_coordinates_are_skipped_and_counted():
    invalid = poi("invalid").model_copy(update={"latitude": 91.0})
    candidates, metadata = rank([invalid, poi("valid")])

    assert [candidate.poi_id for candidate in candidates] == ["valid"]
    assert metadata.skipped_invalid_candidate_count == 1
    assert candidates[0].ranking_score is not None


def test_route_progress_uses_route_segments_and_prefers_forward_candidates():
    bent_route = [(0.0, 0.0), (0.01, 0.0), (0.01, 0.01)]
    candidates, _ = rank(
        [
            poi("z-start", route_coordinate=(0.005, 0.0), segment=0),
            poi("a-forward", route_coordinate=(0.01, 0.005), segment=1),
        ],
        make_request(coordinates=bent_route),
    )

    assert [candidate.poi_id for candidate in candidates] == ["z-start", "a-forward"]
    assert candidates[0].route_progress == pytest.approx(0.25, abs=0.01)
    assert candidates[1].route_progress == pytest.approx(0.75, abs=0.01)
    assert "forward_route_progression" in candidates[1].reason_tags


def test_category_diversity_is_a_soft_preference_not_a_quota():
    candidates, _ = rank([
        poi("a-cafe", category="Cafe"),
        poi("b-cafe", category="Cafe"),
        poi("c-restaurant", category="Restaurant"),
    ])

    assert [candidate.poi_id for candidate in candidates] == [
        "a-cafe",
        "c-restaurant",
        "b-cafe",
    ]
    assert "alternative_category" in candidates[1].reason_tags
    assert len(candidates) == 3


def test_ranking_is_deterministic_for_identical_inputs():
    source = [poi("b", distance=20.0), poi("a", distance=20.0)]

    first, _ = rank(source)
    second, _ = rank(source)

    assert [(item.poi_id, item.rank, item.ranking_score) for item in first] == [
        (item.poi_id, item.rank, item.ranking_score) for item in second
    ]


def test_score_breakdown_and_effective_weights_reconstruct_final_score():
    candidates, _ = rank(
        [
            poi("first", route_coordinate=(0.002, 0.0)),
            poi("second", route_coordinate=(0.008, 0.0)),
        ],
        make_request(preferred_categories=["Cafe"]),
    )

    for candidate in candidates:
        assert sum(candidate.effective_weights.values()) == pytest.approx(1.0)
        reconstructed = sum(
            candidate.score_breakdown[signal] * weight
            for signal, weight in candidate.effective_weights.items()
        )
        assert candidate.ranking_score == pytest.approx(reconstructed)
        assert all(
            value is None or 0.0 <= value <= 1.0
            for value in candidate.score_breakdown.values()
        )


def test_empty_candidate_list_returns_empty_ranked_list():
    candidates, metadata = rank([])

    assert candidates == []
    assert metadata.skipped_invalid_candidate_count == 0


def test_service_uses_the_local_semantic_index_for_explicit_preference_query(monkeypatch):
    calls = {}

    def fake_search(query, *, k, evidence):
        calls.update(query=query, k=k, evidence=evidence)
        return pd.DataFrame(
            [
                {"restaurant_id": "cafe", "semantic_match": 0.1},
                {"restaurant_id": "restaurant", "semantic_match": 0.9},
            ]
        )

    monkeypatch.setattr(semantic, "search", fake_search)
    dataset = {
        "cafe": {
            "restaurant_id": "cafe",
            "name": "Route Cafe",
            "category": "Cafe",
            "latitude": 0.0,
            "longitude": 0.002,
        },
        "restaurant": {
            "restaurant_id": "restaurant",
            "name": "Route Restaurant",
            "category": "Restaurant",
            "latitude": 0.0,
            "longitude": 0.002,
        },
    }

    response = discovery_service.discover_and_rank_route_pois(
        make_request(preference_query="quiet date"), dataset
    )

    assert calls == {"query": "quiet date", "k": 10_000, "evidence": 0}
    assert response.ranking.personalization_available is True
    assert response.ranking.preference_signals == ["semantic_query"]
    assert response.candidates[0].poi_id == "restaurant"
    assert "matches_preference_query" in response.candidates[0].reason_tags


def test_route_poi_endpoint_discovers_then_returns_ranked_candidates(monkeypatch):
    dataset = {
        "cafe": {
            "restaurant_id": "cafe",
            "name": "Route Cafe",
            "category": "Cafe",
            "latitude": 0.0,
            "longitude": 0.002,
            "community_stars": 4.5,
            "review_count": 40,
            "couple_score": 0.8,
            "address": "12 Example Street",
            "district": "District 1",
            "price_min": 50000,
            "price_max": 100000,
            "price_mid": 75000,
            "opening_hours": "10:00-22:00",
        },
        "restaurant": {
            "restaurant_id": "restaurant",
            "name": "Route Restaurant",
            "category": "Restaurant",
            "latitude": 0.0,
            "longitude": 0.006,
            "community_stars": 4.0,
            "review_count": 20,
            "couple_score": 0.7,
            "address": "20 Example Street",
            "district": "District 1",
            "price_min": 80000,
            "price_max": 150000,
            "price_mid": 110000,
            "opening_hours": "10:00-22:00",
        },
    }
    monkeypatch.setattr(discovery_service, "load_restaurant_metadata", lambda: dataset)
    client = TestClient(app)
    response = client.post(
        "/api/internal/route-pois",
        json={
            "geometry": {"type": "LineString", "coordinates": [[0.0, 0.0], [0.01, 0.0]]},
            "corridor_radius_meters": 100,
            "preferred_categories": ["Cafe"],
        },
        headers={"X-Internal-Token": get_internal_secret()},
    )

    assert response.status_code == 200
    body = response.json()
    assert body["candidate_count"] == 2
    assert body["ranking"]["personalization_available"] is True
    assert body["candidates"][0]["poi_id"] == "cafe"
    assert body["candidates"][0]["rank"] == 1
    assert body["candidates"][0]["score_breakdown"]["preference_relevance"] == 1.0


def test_route_poi_schemas_reject_missing_geojson_type_and_invalid_candidate_data():
    with pytest.raises(ValidationError):
        RoutePoiDiscoveryRequest(
            geometry={"coordinates": [[0.0, 0.0], [0.01, 0.0]]}
        )

    with pytest.raises(ValidationError):
        poi("invalid-coordinate", route_coordinate=(181.0, 0.0))

    with pytest.raises(ValidationError):
        poi("invalid-score", score_breakdown={"route_proximity": 1.1})


def test_route_poi_response_rejects_mismatched_candidate_count():
    with pytest.raises(ValidationError):
        RoutePoiDiscoveryResponse(
            candidates=[],
            candidate_count=1,
            corridor_radius_meters=100,
        )
