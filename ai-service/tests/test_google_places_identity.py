import math

import httpx

from google_places_identity import (
    FIELD_MASK,
    GooglePlaceCandidate,
    SourcePoi,
    parse_nearby_candidates,
    resolve_candidate,
    resolve_selected_poi,
)


def source(**overrides):
    values = {
        "poi_id": "poi-1", "name": "Cà Phê Hương", "latitude": 10.7769,
        "longitude": 106.7009, "category": "cafe", "address": "1 Nguyen Hue, District 1",
    }
    values.update(overrides)
    return SourcePoi(**values)


def candidate(**overrides):
    values = {
        "place_id": "ChIJverified", "name": "Ca Phe Huong", "latitude": 10.77691,
        "longitude": 106.70091, "address": "1 Nguyen Hue, District 1", "types": ("cafe",),
    }
    values.update(overrides)
    return GooglePlaceCandidate(**values)


def test_strong_match_preserves_canonical_poi_identity():
    result = resolve_candidate(source(), [candidate()])
    assert result.status == "matched"
    assert result.poi_id == "poi-1"
    assert result.google_place_id == "ChIJverified"
    assert result.confidence is not None


def test_name_and_accent_normalization_supports_vietnamese_names():
    assert resolve_candidate(source(), [candidate()]).status == "matched"


def test_mismatched_category_is_rejected():
    assert resolve_candidate(source(category="restaurant"), [candidate(types=("bar",))]).status == "not_found"


def test_distant_same_name_candidate_is_rejected():
    assert resolve_candidate(source(), [candidate(latitude=10.80, longitude=106.73)]).status == "not_found"


def test_same_name_branches_are_ambiguous_when_scores_are_close():
    result = resolve_candidate(source(), [candidate(place_id="first"), candidate(place_id="second", latitude=10.77692, longitude=106.70092)])
    assert result.status == "ambiguous"
    assert result.google_place_id is None


def test_invalid_source_coordinates_remain_unresolved():
    result = resolve_candidate(source(latitude=math.nan), [candidate()])
    assert result.status == "not_found"
    assert result.google_place_id is None


def test_parser_skips_invalid_coordinates():
    assert parse_nearby_candidates({"places": []}) == []
    assert parse_nearby_candidates({"places": [{"id": "bad", "displayName": {"text": "Bad"}, "location": {"latitude": 999, "longitude": 0}}]}) == []


def test_provider_uses_minimal_field_mask_and_radius(monkeypatch):
    captured = {}

    class FakeResponse:
        status_code = 200
        def raise_for_status(self):
            return None
        def json(self):
            return {"places": [{"id": "ChIJverified", "displayName": {"text": "Ca Phe Huong"}, "location": {"latitude": 10.77691, "longitude": 106.70091}, "formattedAddress": "1 Nguyen Hue, District 1", "types": ["cafe"]}]}

    class FakeClient:
        def __init__(self, **kwargs): captured["timeout"] = kwargs["timeout"]
        def __enter__(self): return self
        def __exit__(self, *args): return False
        def post(self, url, *, json, headers):
            captured.update(url=url, json=json, headers=headers)
            return FakeResponse()

    monkeypatch.setattr("google_places_identity.httpx.Client", FakeClient)
    monkeypatch.setattr("google_places_identity.config.GOOGLE_PLACES_API_KEY", "test-key")
    result = resolve_selected_poi(source())
    assert result.status == "matched"
    assert captured["headers"]["X-Goog-FieldMask"] == FIELD_MASK
    assert captured["json"]["locationRestriction"]["circle"]["radius"] == 150
    assert captured["json"]["includedTypes"] == ["cafe"]


def test_provider_missing_key_is_unavailable(monkeypatch):
    monkeypatch.setattr("google_places_identity.config.GOOGLE_PLACES_API_KEY", "")
    result = resolve_selected_poi(source())
    assert result.status == "unavailable"
    assert result.reason == "provider_not_configured"


def test_empty_provider_results_are_not_found(monkeypatch):
    class FakeResponse:
        status_code = 200
        def raise_for_status(self): return None
        def json(self): return {"places": []}
    class FakeClient:
        def __init__(self, **kwargs): pass
        def __enter__(self): return self
        def __exit__(self, *args): return False
        def post(self, *args, **kwargs): return FakeResponse()
    monkeypatch.setattr("google_places_identity.httpx.Client", FakeClient)
    monkeypatch.setattr("google_places_identity.config.GOOGLE_PLACES_API_KEY", "test-key")
    result = resolve_selected_poi(source())
    assert result.status == "not_found"
    assert result.reason == "no_candidates"


def test_provider_http_error_is_sanitized(monkeypatch):
    class FakeResponse:
        status_code = 429
        def raise_for_status(self): return None
    class FakeClient:
        def __init__(self, **kwargs): pass
        def __enter__(self): return self
        def __exit__(self, *args): return False
        def post(self, *args, **kwargs): return FakeResponse()
    monkeypatch.setattr("google_places_identity.httpx.Client", FakeClient)
    monkeypatch.setattr("google_places_identity.config.GOOGLE_PLACES_API_KEY", "test-key")
    result = resolve_selected_poi(source())
    assert result.status == "unavailable"
    assert result.reason == "provider_request_failed"


def test_malformed_provider_json_is_sanitized(monkeypatch):
    class FakeResponse:
        status_code = 200
        def raise_for_status(self): return None
        def json(self): raise ValueError("provider response leaked")
    class FakeClient:
        def __init__(self, **kwargs): pass
        def __enter__(self): return self
        def __exit__(self, *args): return False
        def post(self, *args, **kwargs): return FakeResponse()
    monkeypatch.setattr("google_places_identity.httpx.Client", FakeClient)
    monkeypatch.setattr("google_places_identity.config.GOOGLE_PLACES_API_KEY", "test-key")
    result = resolve_selected_poi(source())
    assert result.status == "unavailable"
    assert result.reason == "provider_request_failed"


def test_invalid_radius_configuration_does_not_call_provider(monkeypatch):
    monkeypatch.setattr("google_places_identity.config.GOOGLE_PLACES_API_KEY", "test-key")
    monkeypatch.setattr("google_places_identity.config.GOOGLE_PLACES_SEARCH_RADIUS_METERS", 5001)
    result = resolve_selected_poi(source())
    assert result.status == "unavailable"
    assert result.reason == "invalid_provider_configuration"


def test_provider_timeout_is_sanitized(monkeypatch):
    class FakeClient:
        def __init__(self, **kwargs): pass
        def __enter__(self): return self
        def __exit__(self, *args): return False
        def post(self, *args, **kwargs): raise httpx.ReadTimeout("secret endpoint and query")

    monkeypatch.setattr("google_places_identity.httpx.Client", FakeClient)
    monkeypatch.setattr("google_places_identity.config.GOOGLE_PLACES_API_KEY", "test-key")
    result = resolve_selected_poi(source())
    assert result.status == "unavailable"
    assert result.reason == "provider_request_failed"
    assert "secret" not in str(result)
