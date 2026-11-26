import asyncio

from google_places_identity import GooglePlaceResolution, SourcePoi
from schemas import GooglePlaceResolutionRequest
from server import resolve_selected_google_places


def test_internal_resolution_endpoint_processes_only_supplied_selected_pois(monkeypatch):
    calls = []

    def fake_resolver(poi: SourcePoi):
        calls.append(poi.poi_id)
        return GooglePlaceResolution(
            poi_id=poi.poi_id,
            status="matched",
            google_place_id=f"google-{poi.poi_id}",
            confidence=0.9,
            method="nearby_search",
        )

    monkeypatch.setattr("server.resolve_selected_poi", fake_resolver)
    request = GooglePlaceResolutionRequest(pois=[{
        "poi_id": "selected-1",
        "name": "Selected Cafe",
        "latitude": 10.77,
        "longitude": 106.70,
        "category": "cafe",
    }])

    response = asyncio.run(resolve_selected_google_places(request))
    assert calls == ["selected-1"]
    assert response.results[0].poi_id == "selected-1"
    assert response.results[0].google_place_id == "google-selected-1"


def test_internal_resolution_endpoint_keeps_provider_failures_per_poi(monkeypatch):
    monkeypatch.setattr(
        "server.resolve_selected_poi",
        lambda poi: GooglePlaceResolution(poi_id=poi.poi_id, status="unavailable", reason="provider_not_configured"),
    )
    request = GooglePlaceResolutionRequest(pois=[{
        "poi_id": "selected-1",
        "name": "Selected Cafe",
        "latitude": 10.77,
        "longitude": 106.70,
    }])

    response = asyncio.run(resolve_selected_google_places(request))
    assert response.results[0].status == "unavailable"
    assert response.results[0].google_place_id is None
