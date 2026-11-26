"""Integration and Unit Tests for CoupleLife AI Unified Backend."""
import pytest
from fastapi.testclient import TestClient
import sys
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent.parent
sys.path.insert(0, str(BASE_DIR))
sys.path.insert(0, str(BASE_DIR / "backend"))

from backend.app.main import app
from backend.app.api.v1.itineraries import _build_google_maps_route_url

client = TestClient(app)


def test_google_maps_route_url_preserves_all_ordered_stops_and_uses_address_for_missing_coordinates():
    url = _build_google_maps_route_url([
        {"name": "Origin", "latitude": 10.1, "longitude": 106.1},
        {"name": "Stop One", "latitude": 10.2, "longitude": 106.2},
        {"name": "Stop Two", "latitude": None, "longitude": None, "address": "2 Test Street"},
        {"name": "Destination", "latitude": 10.4, "longitude": 106.4},
    ])

    assert "origin=10.100000%2C106.100000" in url
    assert "destination=10.400000%2C106.400000" in url
    assert "10.200000%2C106.200000%7CStop%20Two%2C%202%20Test%20Street" in url
    assert "10.7769" not in url
    assert "106.7009" not in url


def test_root_endpoint():
    response = client.get("/")
    assert response.status_code == 200
    data = response.json()
    assert data["service"] == "CoupleLife AI"
    assert data["status"] == "online"


def test_health_endpoint():
    response = client.get("/api/v1/health")
    assert response.status_code == 200
    data = response.json()
    assert data["status"] in ("healthy", "degraded")
    assert data["database"]["total_places"] >= 853


def test_list_places_pagination():
    response = client.get("/api/v1/places?page=1&limit=10")
    assert response.status_code == 200
    data = response.json()
    assert "total" in data
    assert len(data["items"]) == 10
    first = data["items"][0]
    assert "id" in first
    assert "name" in first
    assert "category" in first


def test_search_places():
    response = client.get("/api/v1/places/search?q=Quận 1")
    assert response.status_code == 200
    items = response.json()
    assert isinstance(items, list)


def test_recommendations_endpoint():
    payload = {
        "query": "Tìm quán cà phê lãng mạn ở Quận 1",
        "person_a": {
            "name": "Minh",
            "district": "Quận 1",
            "budget_max": 200000
        },
        "person_b": {
            "name": "Linh",
            "district": "Quận 1",
            "budget_max": 200000
        },
        "limit": 5,
        "use_llm": False
    }
    response = client.post("/api/v1/recommendations", json=payload)
    assert response.status_code == 200
    res = response.json()
    assert res["status"] == "success"
    assert "data" in res
    assert "items" in res["data"]
    assert len(res["data"]["items"]) > 0


def test_itinerary_generation_endpoint():
    # Lấy 1 quán bất kỳ từ DB
    p_resp = client.get("/api/v1/places?limit=1")
    first_place = p_resp.json()["items"][0]

    payload = {
        "fixed_restaurant_id": first_place["id"],
        "num_stops": 3,
        "start_time": "18:00",
        "total_budget_couple": 500000
    }
    response = client.post("/api/v1/itineraries/generate", json=payload)
    assert response.status_code == 200
    data = response.json()["data"]
    assert data["total_stops"] >= 2
    assert len(data["stops"]) >= 2
    assert data["stops"][0]["is_fixed"] is True


def test_itinerary_generation_rejects_unknown_fixed_place_without_substitution():
    response = client.post(
        "/api/v1/itineraries/generate",
        json={"fixed_restaurant_id": "unknown-test-place", "num_stops": 3},
    )

    assert response.status_code == 404
    assert "unknown-test-place" in response.json()["detail"]
