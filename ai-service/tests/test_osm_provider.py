import logging
import os
import sys

import pytest
import httpx

CURRENT_DIR = os.path.dirname(os.path.abspath(__file__))
AI_SERVICE_DIR = os.path.abspath(os.path.join(CURRENT_DIR, ".."))
if AI_SERVICE_DIR not in sys.path:
    sys.path.insert(0, AI_SERVICE_DIR)

import config as cfg
from poi_discovery import service as discovery_service
from poi_discovery.osm_provider import (
    OSMProviderError,
    OSMProviderFailure,
    OSMDiscoveryResult,
    build_overpass_query,
    normalize_osm_element,
    parse_overpass_response,
    _sample_route_points,
)
from poi_discovery import osm_provider
from schemas import RoutePoiDiscoveryRequest


def request(categories=None, preferred_categories=None, limit=None):
    return RoutePoiDiscoveryRequest(
        geometry={"type": "LineString", "coordinates": [(106.70, 10.77), (106.71, 10.78)]},
        corridor_radius_meters=500,
        categories=categories,
        preferred_categories=preferred_categories,
        limit=limit,
    )


def internal_cafe():
    return {
        "restaurant_id": "internal-1",
        "name": "Internal Cafe",
        "category": "cafe",
        "address": "1 Main Street",
        "latitude": 10.77,
        "longitude": 106.70,
        "community_stars": 4.5,
        "review_count": 25,
        "couple_score": 0.8,
    }


def osm_record(record_id, name, *, address=None, latitude=10.77, longitude=106.70):
    return {
        "restaurant_id": f"osm_node_{record_id}",
        "source_provider": "openstreetmap",
        "source_origin": "openstreetmap_overpass",
        "osm_id": record_id,
        "osm_type": "node",
        "name": name,
        "category": "cafe",
        "address": address,
        "latitude": latitude,
        "longitude": longitude,
    }


def test_overpass_query_uses_route_points_and_category_filters():
    query = build_overpass_query(request(["cafe"]))

    assert "nwr(around:500,10.770000,106.700000)[\"amenity\"=\"cafe\"]" in query
    assert "out center tags;" in query
    assert "restaurant" not in query


def test_preferred_categories_do_not_become_hard_overpass_filters():
    query = build_overpass_query(request(preferred_categories=["cafe"]))

    assert '"amenity"~"' in query
    assert "restaurant" in query
    assert "cafe" in query


def test_category_aliases_cover_localized_user_categories():
    query = build_overpass_query(request(["Cà phê"]))

    assert 'nwr(around:500,10.770000,106.700000)["amenity"="cafe"]' in query


@pytest.mark.parametrize(
    ("requested_category", "normalized_category"),
    [
        ("bar", "cafe"),
        ("drink", "cafe"),
        ("food", "restaurant"),
        ("tourism", "attraction"),
        ("cafe", "cafe"),
        ("restaurant", "restaurant"),
        ("attraction", "attraction"),
    ],
)
def test_osm_category_aliases_survive_full_discovery_filtering(
    monkeypatch, requested_category, normalized_category
):
    monkeypatch.setattr(cfg, "OSM_DISCOVERY_ENABLED", True)
    monkeypatch.setattr(discovery_service, "load_restaurant_metadata", lambda: {})
    candidate = osm_record(300, f"{requested_category} place")
    candidate["category"] = normalized_category
    monkeypatch.setattr(
        discovery_service,
        "discover_osm_pois",
        lambda _request: OSMDiscoveryResult(
            [candidate],
            status="success",
            duration_ms=1.0,
            retry_count=0,
            raw_element_count=1,
            normalized_candidate_count=1,
        ),
    )

    response = discovery_service.discover_route_pois(
        request(categories=[requested_category]), None
    )

    assert response.candidate_count == 1
    assert response.candidates[0].category == normalized_category


def test_unrelated_osm_category_is_still_rejected(monkeypatch):
    monkeypatch.setattr(cfg, "OSM_DISCOVERY_ENABLED", True)
    monkeypatch.setattr(discovery_service, "load_restaurant_metadata", lambda: {})
    candidate = osm_record(301, "Unrelated Restaurant")
    candidate["category"] = "restaurant"
    monkeypatch.setattr(
        discovery_service,
        "discover_osm_pois",
        lambda _request: OSMDiscoveryResult(
            [candidate],
            status="success",
            duration_ms=1.0,
            retry_count=0,
            raw_element_count=1,
            normalized_candidate_count=1,
        ),
    )

    response = discovery_service.discover_route_pois(
        request(categories=["bar"]), None
    )

    assert response.candidate_count == 0


def test_route_sampling_uses_distance_not_vertex_density():
    dense_segment = [(106.70 + index * 0.00001, 10.77) for index in range(101)]
    coordinates = dense_segment + [(106.80, 10.77), (106.90, 10.77)]

    sampled = _sample_route_points(coordinates, 3)

    assert sampled[0] == coordinates[0]
    assert sampled[-1] == coordinates[-1]
    assert sampled[1][0] > 106.75


def test_normalizes_node_way_and_relation_coordinates_and_identity():
    elements = [
        {"type": "node", "id": 10, "lat": 10.77, "lon": 106.70, "tags": {"name": "Cafe", "amenity": "cafe"}},
        {"type": "way", "id": 11, "center": {"lat": 10.771, "lon": 106.701}, "tags": {"name": "Park", "leisure": "park"}},
        {"type": "relation", "id": 12, "center": {"lat": 10.772, "lon": 106.702}, "tags": {"name": "Museum", "tourism": "museum"}},
    ]

    records = parse_overpass_response({"elements": elements})

    assert [record["restaurant_id"] for record in records] == [
        "osm_node_10", "osm_way_11", "osm_relation_12"
    ]
    assert records[0]["source_provider"] == "openstreetmap"
    assert records[1]["category"] == "park"
    assert records[2]["osm_type"] == "relation"


def test_rejects_missing_names_coordinates_and_invalid_elements():
    assert normalize_osm_element({"type": "node", "id": 1, "lat": 10, "lon": 106, "tags": {}}) is None
    assert normalize_osm_element({"type": "node", "id": 2, "lat": 91, "lon": 106, "tags": {"name": "Bad"}}) is None
    assert normalize_osm_element({"type": "way", "id": 3, "tags": {"name": "No geometry"}}) is None

    with pytest.raises(OSMProviderError):
        parse_overpass_response({"version": 0.6})


def test_discovery_uses_mocked_overpass_response(monkeypatch):
    class FakeResponse:
        def raise_for_status(self):
            return None

        def json(self):
            return {"elements": [{
                "type": "node",
                "id": 42,
                "lat": 10.77,
                "lon": 106.70,
                "tags": {"name": "Mock Cafe", "amenity": "cafe"},
            }]}

    class FakeClient:
        def __init__(self, **_kwargs):
            pass

        def __enter__(self):
            return self

        def __exit__(self, *_args):
            return None

        def post(self, *_args, **_kwargs):
            return FakeResponse()

    monkeypatch.setattr(osm_provider.httpx, "Client", FakeClient)

    records = osm_provider.discover_osm_pois(request(["cafe"]))

    assert records[0]["restaurant_id"] == "osm_node_42"
    assert records.status == "success"
    assert records.raw_element_count == 1
    assert records.normalized_candidate_count == 1
    assert records.duration_ms >= 0
    assert records.retry_count == 0


def test_discovery_empty_response_is_classified_without_error(monkeypatch):
    class EmptyResponse:
        def raise_for_status(self):
            return None

        def json(self):
            return {"elements": []}

    class EmptyClient:
        def __init__(self, **_kwargs):
            pass

        def __enter__(self):
            return self

        def __exit__(self, *_args):
            return None

        def post(self, *_args, **_kwargs):
            return EmptyResponse()

    monkeypatch.setattr(osm_provider.httpx, "Client", EmptyClient)

    records = osm_provider.discover_osm_pois(request(["cafe"]))

    assert records == []
    assert records.status == "empty"
    assert records.raw_element_count == 0
    assert records.normalized_candidate_count == 0


def test_raw_elements_rejected_during_normalization_are_filtered_empty(monkeypatch):
    class InvalidElementResponse:
        def raise_for_status(self):
            return None

        def json(self):
            return {
                "elements": [
                    {"type": "node", "id": 1, "lat": 10.77, "lon": 106.70, "tags": {}},
                ]
            }

    class InvalidElementClient:
        def __init__(self, **_kwargs):
            pass

        def __enter__(self):
            return self

        def __exit__(self, *_args):
            return None

        def post(self, *_args, **_kwargs):
            return InvalidElementResponse()

    monkeypatch.setattr(osm_provider.httpx, "Client", InvalidElementClient)

    records = osm_provider.discover_osm_pois(request(["cafe"]))

    assert records.status == "filtered_empty"
    assert records.raw_element_count == 1
    assert records.normalized_candidate_count == 0


def test_provider_failures_are_classified_without_raw_error_details(monkeypatch):
    request_object = httpx.Request("POST", "https://provider.invalid/api")
    errors = [
        (httpx.ReadTimeout("secret timeout", request=request_object), "timeout", "timeout"),
        (
            httpx.HTTPStatusError(
                "secret rate limit",
                request=request_object,
                response=httpx.Response(429, request=request_object),
            ),
            "rate_limited",
            "http_429",
        ),
        (
            httpx.HTTPStatusError(
                "secret server error",
                request=request_object,
                response=httpx.Response(503, request=request_object),
            ),
            "unavailable",
            "http_5xx",
        ),
        (httpx.ConnectError("secret connection", request=request_object), "unavailable", "connection_error"),
    ]

    for provider_error, expected_status, expected_category in errors:
        class FailingClient:
            def __init__(self, **_kwargs):
                pass

            def __enter__(self):
                return self

            def __exit__(self, *_args):
                return None

            def post(self, *_args, **_kwargs):
                raise provider_error

        monkeypatch.setattr(osm_provider.httpx, "Client", FailingClient)
        monkeypatch.setattr(cfg, "OSM_MAX_RETRIES", 0)

        with pytest.raises(OSMProviderError) as error:
            osm_provider.discover_osm_pois(request(["cafe"]))

        assert error.value.failure.status == expected_status
        assert error.value.failure.failure_category == expected_category
        assert error.value.failure.duration_ms >= 0
        assert "secret" not in str(error.value)


def test_invalid_provider_responses_are_classified(monkeypatch):
    class InvalidResponse:
        def raise_for_status(self):
            return None

        def json(self):
            return {"version": 0.6}

    class InvalidClient:
        def __init__(self, **_kwargs):
            pass

        def __enter__(self):
            return self

        def __exit__(self, *_args):
            return None

        def post(self, *_args, **_kwargs):
            return InvalidResponse()

    monkeypatch.setattr(osm_provider.httpx, "Client", InvalidClient)
    monkeypatch.setattr(cfg, "OSM_MAX_RETRIES", 0)

    with pytest.raises(OSMProviderError) as error:
        osm_provider.discover_osm_pois(request(["cafe"]))

    assert error.value.failure.status == "invalid_response"
    assert error.value.failure.failure_category == "invalid_structure"


def test_malformed_json_is_classified_as_invalid_response(monkeypatch):
    class MalformedResponse:
        def raise_for_status(self):
            return None

        def json(self):
            raise ValueError("secret malformed response")

    class MalformedClient:
        def __init__(self, **_kwargs):
            pass

        def __enter__(self):
            return self

        def __exit__(self, *_args):
            return None

        def post(self, *_args, **_kwargs):
            return MalformedResponse()

    monkeypatch.setattr(osm_provider.httpx, "Client", MalformedClient)
    monkeypatch.setattr(cfg, "OSM_MAX_RETRIES", 0)

    with pytest.raises(OSMProviderError) as error:
        osm_provider.discover_osm_pois(request(["cafe"]))

    assert error.value.failure.status == "invalid_response"
    assert error.value.failure.failure_category == "invalid_json"
    assert "secret" not in str(error.value)


def test_discovery_retries_bounded_provider_failures(monkeypatch):
    attempts = 0

    class FailingClient:
        def __init__(self, **_kwargs):
            pass

        def __enter__(self):
            return self

        def __exit__(self, *_args):
            return None

        def post(self, *_args, **_kwargs):
            nonlocal attempts
            attempts += 1
            raise httpx.ReadTimeout("synthetic timeout")

    monkeypatch.setattr(osm_provider.httpx, "Client", FailingClient)
    monkeypatch.setattr(cfg, "OSM_MAX_RETRIES", 1)

    with pytest.raises(OSMProviderError) as error:
        osm_provider.discover_osm_pois(request(["cafe"]))

    assert attempts == 2
    assert error.value.failure.status == "timeout"
    assert error.value.failure.failure_category == "timeout"
    assert error.value.failure.retry_count == 1


def test_disabled_osm_does_not_change_existing_route_discovery(monkeypatch):
    monkeypatch.setattr(cfg, "OSM_DISCOVERY_ENABLED", False)
    called = False

    def fail_if_called(_request):
        nonlocal called
        called = True
        raise AssertionError("disabled OSM provider should not be called")

    monkeypatch.setattr(discovery_service, "discover_osm_pois", fail_if_called)
    response = discovery_service.discover_route_pois(
        request(),
        {
            "internal-1": {
                "restaurant_id": "internal-1",
                "name": "Internal Cafe",
                "category": "cafe",
                "latitude": 10.77,
                "longitude": 106.70,
            }
        },
    )

    assert called is False
    assert [candidate.poi_id for candidate in response.candidates] == ["internal-1"]


def test_internal_dataset_and_osm_enabled_merge_unique_and_duplicate_candidates(monkeypatch):
    monkeypatch.setattr(cfg, "OSM_DISCOVERY_ENABLED", True)
    monkeypatch.setattr(discovery_service, "load_restaurant_metadata", lambda: {
        "internal-1": internal_cafe(),
    })
    calls = 0

    def mocked_osm(_request):
        nonlocal calls
        calls += 1
        return [
            osm_record(99, "Internal Cafe", address="1 Main Street", longitude=106.70001),
            osm_record(100, "Route Park", address="2 Park Road", latitude=10.771, longitude=106.701),
        ]

    monkeypatch.setattr(discovery_service, "discover_osm_pois", mocked_osm)

    response = discovery_service.discover_route_pois(request(), None)

    assert calls == 1
    assert [candidate.poi_id for candidate in response.candidates] == [
        "internal-1", "osm_node_100"
    ]
    assert response.candidates[0].source_provider == "internal+openstreetmap"
    assert response.candidates[0].osm_id == 99
    assert response.candidates[1].source_provider == "openstreetmap"


def test_internal_dataset_and_osm_disabled_does_not_invoke_provider(monkeypatch):
    monkeypatch.setattr(cfg, "OSM_DISCOVERY_ENABLED", False)
    monkeypatch.setattr(discovery_service, "load_restaurant_metadata", lambda: {
        "internal-1": internal_cafe(),
    })

    def fail_if_called(_request):
        raise AssertionError("OSM must not run when disabled")

    monkeypatch.setattr(discovery_service, "discover_osm_pois", fail_if_called)

    response = discovery_service.discover_route_pois(request(), None)

    assert [candidate.poi_id for candidate in response.candidates] == ["internal-1"]


def test_empty_internal_dataset_allows_osm_only_discovery_and_ranking(monkeypatch):
    monkeypatch.setattr(cfg, "OSM_DISCOVERY_ENABLED", True)
    monkeypatch.setattr(discovery_service, "load_restaurant_metadata", lambda: {})
    monkeypatch.setattr(
        discovery_service,
        "discover_osm_pois",
        lambda _request: [osm_record(101, "OSM Cafe", address="3 Route Road")],
    )

    response = discovery_service.discover_and_rank_route_pois(request(limit=1), None)

    assert response.candidate_count == 1
    assert response.candidates[0].poi_id == "osm_node_101"
    assert response.candidates[0].rank == 1
    assert response.candidates[0].source_provider == "openstreetmap"


def test_osm_failure_preserves_internal_candidates_without_fabrication(monkeypatch):
    monkeypatch.setattr(cfg, "OSM_DISCOVERY_ENABLED", True)
    monkeypatch.setattr(discovery_service, "load_restaurant_metadata", lambda: {
        "internal-1": internal_cafe(),
    })
    monkeypatch.setattr(
        discovery_service,
        "discover_osm_pois",
        lambda _request: (_ for _ in ()).throw(OSMProviderError("synthetic failure")),
    )

    response = discovery_service.discover_route_pois(request(), None)

    assert [candidate.poi_id for candidate in response.candidates] == ["internal-1"]
    assert all(candidate.source_provider != "openstreetmap" for candidate in response.candidates)


def test_empty_osm_response_keeps_internal_response_valid(monkeypatch):
    monkeypatch.setattr(cfg, "OSM_DISCOVERY_ENABLED", True)
    monkeypatch.setattr(discovery_service, "load_restaurant_metadata", lambda: {
        "internal-1": internal_cafe(),
    })
    monkeypatch.setattr(discovery_service, "discover_osm_pois", lambda _request: [])

    response = discovery_service.discover_route_pois(request(), None)

    assert response.candidate_count == 1
    assert response.candidates[0].poi_id == "internal-1"


def test_full_hybrid_discovery_and_ranking_retains_unique_osm_candidate(monkeypatch):
    monkeypatch.setattr(cfg, "OSM_DISCOVERY_ENABLED", True)
    monkeypatch.setattr(discovery_service, "load_restaurant_metadata", lambda: {
        "internal-1": internal_cafe(),
    })
    monkeypatch.setattr(discovery_service, "discover_osm_pois", lambda _request: [
        osm_record(99, "Internal Cafe", address="1 Main Street", longitude=106.70001),
        osm_record(100, "New Route Cafe", address="4 Route Road", latitude=10.771, longitude=106.701),
    ])

    response = discovery_service.discover_and_rank_route_pois(request(limit=2), None)

    assert response.candidate_count == 2
    assert {candidate.poi_id for candidate in response.candidates} == {
        "internal-1", "osm_node_100"
    }
    assert [candidate.rank for candidate in response.candidates] == [1, 2]
    canonical = next(candidate for candidate in response.candidates if candidate.poi_id == "internal-1")
    assert canonical.source_provider == "internal+openstreetmap"
    assert canonical.osm_id == 99


def test_runtime_dataset_failure_preserves_error_when_osm_disabled(monkeypatch):
    monkeypatch.setattr(cfg, "OSM_DISCOVERY_ENABLED", False)
    osm_called = False

    def failing_loader():
        raise RuntimeError("synthetic dataset failure")

    def mocked_osm(_request):
        nonlocal osm_called
        osm_called = True
        return []

    monkeypatch.setattr(discovery_service, "load_restaurant_metadata", failing_loader)
    monkeypatch.setattr(discovery_service, "discover_osm_pois", mocked_osm)

    with pytest.raises(RuntimeError, match="Runtime POI dataset unavailable") as error:
        discovery_service.discover_route_pois(request(), None)

    assert osm_called is False
    assert "synthetic dataset failure" not in str(error.value)


def test_runtime_dataset_failure_uses_osm_fallback_and_respects_limit(monkeypatch):
    monkeypatch.setattr(cfg, "OSM_DISCOVERY_ENABLED", True)

    def failing_loader():
        raise RuntimeError("synthetic dataset failure")

    osm_called = 0

    def mocked_osm(_request):
        nonlocal osm_called
        osm_called += 1
        return [
            osm_record(101, "OSM Cafe", address="3 Route Road"),
            osm_record(102, "OSM Cafe 2", address="4 Route Road", latitude=10.771, longitude=106.701),
        ]

    monkeypatch.setattr(discovery_service, "load_restaurant_metadata", failing_loader)
    monkeypatch.setattr(discovery_service, "discover_osm_pois", mocked_osm)

    response = discovery_service.discover_and_rank_route_pois(request(limit=1), None)

    assert osm_called == 1
    assert response.candidate_count == 1
    assert len(response.candidates) == 1
    assert response.candidates[0].source_provider == "openstreetmap"
    assert response.candidates[0].rank == 1


def test_runtime_dataset_failure_and_osm_failure_raise_controlled_error(monkeypatch):
    monkeypatch.setattr(cfg, "OSM_DISCOVERY_ENABLED", True)

    def failing_loader():
        raise RuntimeError("secret dataset details")

    monkeypatch.setattr(discovery_service, "load_restaurant_metadata", failing_loader)
    monkeypatch.setattr(
        discovery_service,
        "discover_osm_pois",
        lambda _request: (_ for _ in ()).throw(OSMProviderError("secret provider details")),
    )

    with pytest.raises(OSMProviderError, match="Route POI discovery is unavailable") as error:
        discovery_service.discover_route_pois(request(), None)

    assert "secret" not in str(error.value)


def test_explicit_non_empty_dataset_skips_loader_and_osm(monkeypatch):
    monkeypatch.setattr(cfg, "OSM_DISCOVERY_ENABLED", True)
    loader_called = False
    osm_called = False

    def fail_loader():
        nonlocal loader_called
        loader_called = True
        raise AssertionError("runtime loader must not run")

    def fail_osm(_request):
        nonlocal osm_called
        osm_called = True
        raise AssertionError("OSM must not run for an explicit dataset")

    monkeypatch.setattr(discovery_service, "load_restaurant_metadata", fail_loader)
    monkeypatch.setattr(discovery_service, "discover_osm_pois", fail_osm)

    response = discovery_service.discover_route_pois(
        request(), {"internal-1": internal_cafe()}
    )

    assert loader_called is False
    assert osm_called is False
    assert [candidate.poi_id for candidate in response.candidates] == ["internal-1"]


def test_explicit_empty_dataset_remains_authoritative(monkeypatch):
    monkeypatch.setattr(cfg, "OSM_DISCOVERY_ENABLED", True)
    loader_called = False
    osm_called = False

    def fail_loader():
        nonlocal loader_called
        loader_called = True
        raise AssertionError("runtime loader must not run")

    def fail_osm(_request):
        nonlocal osm_called
        osm_called = True
        raise AssertionError("OSM must not run for an explicit empty dataset")

    monkeypatch.setattr(discovery_service, "load_restaurant_metadata", fail_loader)
    monkeypatch.setattr(discovery_service, "discover_osm_pois", fail_osm)

    response = discovery_service.discover_route_pois(request(), {})

    assert loader_called is False
    assert osm_called is False
    assert response.candidates == []
    assert response.candidate_count == 0


def test_provider_outcome_log_is_sanitized_and_emitted_once(monkeypatch, caplog):
    monkeypatch.setattr(cfg, "OSM_DISCOVERY_ENABLED", True)
    monkeypatch.setattr(discovery_service, "load_restaurant_metadata", lambda: {})
    monkeypatch.setattr(
        discovery_service,
        "discover_osm_pois",
        lambda _request: OSMDiscoveryResult(
            [osm_record(201, "Sensitive POI", address="Private Address")],
            status="success",
            duration_ms=12.5,
            retry_count=1,
            raw_element_count=1,
            normalized_candidate_count=1,
        ),
    )
    caplog.set_level(logging.DEBUG, logger="poi_discovery.service")

    discovery_service.discover_route_pois(request(), None)

    outcome_records = [
        record
        for record in caplog.records
        if getattr(record, "event", None) == "route_poi_provider_outcome"
    ]
    assert len(outcome_records) == 1
    outcome = outcome_records[0]
    assert outcome.provider == "openstreetmap"
    assert outcome.status == "success"
    assert outcome.duration_ms == 12.5
    assert outcome.retry_count == 1
    assert outcome.raw_element_count == 1
    assert outcome.normalized_candidate_count == 1
    assert outcome.eligible_candidate_count == 1
    assert "Sensitive POI" not in outcome.getMessage()
    assert "Private Address" not in outcome.getMessage()
    assert "106.70" not in outcome.getMessage()


def test_filtered_empty_outcome_reports_zero_retained_candidates(monkeypatch, caplog):
    monkeypatch.setattr(cfg, "OSM_DISCOVERY_ENABLED", True)
    monkeypatch.setattr(discovery_service, "load_restaurant_metadata", lambda: {})
    monkeypatch.setattr(
        discovery_service,
        "discover_osm_pois",
        lambda _request: OSMDiscoveryResult(
            [osm_record(202, "Outside POI", latitude=10.80, longitude=106.80)],
            status="success",
            duration_ms=3.0,
            retry_count=0,
            raw_element_count=1,
            normalized_candidate_count=1,
        ),
    )
    caplog.set_level(logging.DEBUG, logger="poi_discovery.service")

    response = discovery_service.discover_route_pois(request(), None)

    outcome = next(
        record
        for record in caplog.records
        if getattr(record, "event", None) == "route_poi_provider_outcome"
    )
    assert response.candidate_count == 0
    assert outcome.status == "filtered_empty"
    assert outcome.raw_element_count == 1
    assert outcome.normalized_candidate_count == 1
    assert outcome.eligible_candidate_count == 0


def test_disabled_outcome_is_logged_without_provider_attempt(monkeypatch, caplog):
    monkeypatch.setattr(cfg, "OSM_DISCOVERY_ENABLED", False)
    monkeypatch.setattr(discovery_service, "load_restaurant_metadata", lambda: {
        "internal-1": internal_cafe(),
    })
    caplog.set_level(logging.DEBUG, logger="poi_discovery.service")

    discovery_service.discover_route_pois(request(), None)

    outcome_records = [
        record
        for record in caplog.records
        if getattr(record, "event", None) == "route_poi_provider_outcome"
    ]
    assert len(outcome_records) == 1
    assert outcome_records[0].status == "disabled"
    assert not hasattr(outcome_records[0], "raw_element_count")


def test_failure_outcome_logs_category_without_raw_exception(monkeypatch, caplog):
    monkeypatch.setattr(cfg, "OSM_DISCOVERY_ENABLED", True)
    monkeypatch.setattr(discovery_service, "load_restaurant_metadata", lambda: {
        "internal-1": internal_cafe(),
    })
    monkeypatch.setattr(
        discovery_service,
        "discover_osm_pois",
        lambda _request: (_ for _ in ()).throw(
            OSMProviderError(
                "raw secret provider error",
                failure=OSMProviderFailure(
                    status="unavailable",
                    failure_category="http_5xx",
                    duration_ms=8.0,
                    retry_count=1,
                ),
            )
        ),
    )
    caplog.set_level(logging.DEBUG, logger="poi_discovery.service")

    discovery_service.discover_route_pois(request(), None)

    outcome_records = [
        record
        for record in caplog.records
        if getattr(record, "event", None) == "route_poi_provider_outcome"
    ]
    assert len(outcome_records) == 1
    outcome = outcome_records[0]
    assert outcome.status == "unavailable"
    assert outcome.failure_category == "http_5xx"
    assert "raw secret provider error" not in outcome.getMessage()
    assert "https://" not in outcome.getMessage()


def test_osm_candidates_merge_before_ranking_and_deduplicate_conservatively(monkeypatch):
    monkeypatch.setattr(cfg, "OSM_DISCOVERY_ENABLED", True)
    monkeypatch.setattr(discovery_service, "load_restaurant_metadata", lambda: {
        "internal-1": {
            "restaurant_id": "internal-1",
            "name": "Same Cafe",
            "category": "cafe",
            "address": "1 Main Street",
            "latitude": 10.77,
            "longitude": 106.70,
        }
    })
    monkeypatch.setattr(discovery_service, "discover_osm_pois", lambda _request: [{
        "restaurant_id": "osm_node_99",
        "source_provider": "openstreetmap",
        "osm_id": 99,
        "osm_type": "node",
        "name": "Same Cafe",
        "category": "cafe",
        "address": "1 Main Street",
        "latitude": 10.77001,
        "longitude": 106.70001,
    }])

    response = discovery_service.discover_route_pois(request(), None)

    assert len(response.candidates) == 1
    assert response.candidates[0].poi_id == "internal-1"
    assert response.candidates[0].osm_id == 99
    assert response.candidates[0].source_provider == "internal+openstreetmap"


def test_nearby_same_provider_osm_records_keep_stable_distinct_ids(monkeypatch):
    monkeypatch.setattr(cfg, "OSM_DISCOVERY_ENABLED", True)
    monkeypatch.setattr(discovery_service, "load_restaurant_metadata", lambda: {})
    monkeypatch.setattr(
        discovery_service,
        "discover_osm_pois",
        lambda _request: OSMDiscoveryResult(
            [
                osm_record(110, "Same Name", latitude=10.77000, longitude=106.70000),
                osm_record(111, "Same Name", latitude=10.77001, longitude=106.70001),
            ],
            status="success",
            duration_ms=1.0,
            retry_count=0,
            raw_element_count=2,
            normalized_candidate_count=2,
        ),
    )

    response = discovery_service.discover_route_pois(request(), None)

    assert response.candidate_count == 2
    assert {candidate.poi_id for candidate in response.candidates} == {
        "osm_node_110", "osm_node_111"
    }


def test_osm_failure_falls_back_to_internal_candidates(monkeypatch):
    monkeypatch.setattr(cfg, "OSM_DISCOVERY_ENABLED", True)
    monkeypatch.setattr(discovery_service, "load_restaurant_metadata", lambda: {
        "internal-1": {
            "restaurant_id": "internal-1",
            "name": "Internal Cafe",
            "category": "cafe",
            "latitude": 10.77,
            "longitude": 106.70,
        }
    })
    monkeypatch.setattr(
        discovery_service,
        "discover_osm_pois",
        lambda _request: (_ for _ in ()).throw(OSMProviderError("synthetic failure")),
    )

    response = discovery_service.discover_route_pois(request(), None)

    assert [candidate.poi_id for candidate in response.candidates] == ["internal-1"]
