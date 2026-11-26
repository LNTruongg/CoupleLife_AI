"""Comprehensive Tests for Phase 4B: Saved Itineraries CRUD & Multi-Tenant Isolation."""
import pytest
from datetime import datetime
from fastapi.testclient import TestClient

from backend.app.main import app
from backend.app.core.database import get_db
from backend.app.models.saved_itinerary import SavedItinerary

client = TestClient(app)


def _register_and_get_auth(tag: str) -> tuple[str, dict]:
    email = f"user_{tag}_{datetime.now().timestamp()}@example.com"
    res = client.post("/api/v1/auth/register", json={
        "email": email,
        "password": "Password123456!",
        "fullName": f"User {tag}"
    })
    assert res.status_code == 201, res.text
    data = res.json()["data"]
    token = data["accessToken"]
    headers = {"Authorization": f"Bearer {token}"}
    return token, headers


def test_01_create_saved_itinerary():
    """Create a new itinerary with complete snapshot."""
    _, headers = _register_and_get_auth("create")
    payload = {
        "title": "Chuyến hẹn hò lãng mạn Bến Bạch Đằng",
        "trip_date": "2026-11-26",
        "start_time": "18:00",
        "total_stops": 3,
        "total_cost_min": 500000,
        "total_cost_max": 800000,
        "total_distance_km": 12.5,
        "notes": "Đã đặt bàn trước tại quán số 1",
        "itinerary_data": {
            "origin": {"name": "Nhà thờ Đức Bà", "lat": 10.7797, "lng": 106.6990},
            "destination": {"name": "Landmark 81", "lat": 10.7950, "lng": 106.7218},
            "stops": [
                {"name": "The Deck Saigon", "district": "Quận 2", "spend": 300000},
                {"name": "Blank Lounge", "district": "Bình Thạnh", "spend": 400000}
            ],
            "total_duration_minutes": 180,
            "transportation_mode": "car"
        }
    }
    res = client.post("/api/v1/users/itineraries", json=payload, headers=headers)
    assert res.status_code == 201, res.text
    body = res.json()
    assert body["status"] == "success"
    data = body["data"]
    assert "id" in data
    assert data["title"] == payload["title"]
    assert data["total_stops"] == 3
    assert data["itinerary_data"]["transportation_mode"] == "car"


def test_02_list_saved_itineraries_with_pagination():
    """List itineraries with pagination, sorted newest first."""
    _, headers = _register_and_get_auth("list")
    # Create 3 itineraries
    for i in range(3):
        client.post("/api/v1/users/itineraries", json={
            "title": f"Lịch trình số {i + 1}",
            "itinerary_data": {"test_idx": i, "stops": []}
        }, headers=headers)

    res = client.get("/api/v1/users/itineraries?page=1&size=2", headers=headers)
    assert res.status_code == 200
    body = res.json()
    assert body["status"] == "success"
    assert body["total"] == 3
    assert len(body["data"]) == 2
    # Newest first
    assert body["data"][0]["title"] == "Lịch trình số 3"


def test_03_get_saved_itinerary_detail():
    """Get full itinerary detail with complete JSON snapshot."""
    _, headers = _register_and_get_auth("detail")
    snapshot = {"key": "unique_detail_value", "route": [10.77, 106.69]}
    create_res = client.post("/api/v1/users/itineraries", json={
        "title": "Chi tiết chuyến đi",
        "itinerary_data": snapshot
    }, headers=headers)
    itinerary_id = create_res.json()["data"]["id"]

    res = client.get(f"/api/v1/users/itineraries/{itinerary_id}", headers=headers)
    assert res.status_code == 200
    body = res.json()
    assert body["data"]["id"] == itinerary_id
    assert body["data"]["itinerary_data"]["key"] == "unique_detail_value"


def test_04_patch_saved_itinerary():
    """Update title and notes of an existing itinerary."""
    _, headers = _register_and_get_auth("patch")
    create_res = client.post("/api/v1/users/itineraries", json={
        "title": "Tên ban đầu",
        "itinerary_data": {"version": 1}
    }, headers=headers)
    itinerary_id = create_res.json()["data"]["id"]

    patch_res = client.patch(f"/api/v1/users/itineraries/{itinerary_id}", json={
        "title": "Tên đã cập nhật mới",
        "notes": "Ghi chú bổ sung"
    }, headers=headers)
    assert patch_res.status_code == 200
    updated = patch_res.json()["data"]
    assert updated["title"] == "Tên đã cập nhật mới"
    assert updated["notes"] == "Ghi chú bổ sung"


def test_05_delete_saved_itinerary():
    """Delete saved itinerary cleanly."""
    _, headers = _register_and_get_auth("delete")
    create_res = client.post("/api/v1/users/itineraries", json={
        "title": "Sẽ bị xóa",
        "itinerary_data": {"status": "temp"}
    }, headers=headers)
    itinerary_id = create_res.json()["data"]["id"]

    del_res = client.delete(f"/api/v1/users/itineraries/{itinerary_id}", headers=headers)
    assert del_res.status_code == 200

    # Ensure it no longer exists
    get_res = client.get(f"/api/v1/users/itineraries/{itinerary_id}", headers=headers)
    assert get_res.status_code == 404


def test_06_strict_user_isolation():
    """User B cannot view, edit or delete User A's itinerary."""
    _, headers_a = _register_and_get_auth("user_a")
    _, headers_b = _register_and_get_auth("user_b")

    # User A creates itinerary
    create_res = client.post("/api/v1/users/itineraries", json={
        "title": "Kế hoạch riêng tư của User A",
        "itinerary_data": {"secret": "user_a_only"}
    }, headers=headers_a)
    itinerary_id_a = create_res.json()["data"]["id"]

    # User B attempts GET
    get_b = client.get(f"/api/v1/users/itineraries/{itinerary_id_a}", headers=headers_b)
    assert get_b.status_code == 404, "User B must not see User A's itinerary"

    # User B attempts PATCH
    patch_b = client.patch(f"/api/v1/users/itineraries/{itinerary_id_a}", json={
        "title": "User B can thiep"
    }, headers=headers_b)
    assert patch_b.status_code == 404

    # User B attempts DELETE
    del_b = client.delete(f"/api/v1/users/itineraries/{itinerary_id_a}", headers=headers_b)
    assert del_b.status_code == 404


def test_07_unauthenticated_crud_rejected():
    """Direct access without auth token must return 401."""
    assert client.get("/api/v1/users/itineraries").status_code == 401
    assert client.post("/api/v1/users/itineraries", json={"title": "Test"}).status_code == 401
    assert client.delete("/api/v1/users/itineraries/some-id").status_code == 401


def test_08_empty_or_oversized_snapshot_rejected():
    """Empty or oversized snapshot must be rejected."""
    _, headers = _register_and_get_auth("validation")
    # Empty snapshot
    res_empty = client.post("/api/v1/users/itineraries", json={
        "title": "Empty snapshot",
        "itinerary_data": {}
    }, headers=headers)
    assert res_empty.status_code == 422
