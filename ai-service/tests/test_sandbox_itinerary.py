"""Unit and Integration tests for Step 3: AI Itinerary Development Integration.
Validates:
- Tier 1 and Tier 2 Anchor resolution
- Fixed anchor preservation upon regenerate
- Truthful pricing (PARTIAL_PRICE_DATA) and rating (null community_stars)
- 2-stop and 3-stop behavior, OPTIMIZED_2_STOPS fallback
- Feature Flag Security server-side gating (Production and Unknown environment)
- Bayesian Rating calibration ([0.0, 1.0] bound, Foody prior C=6.966/10 = 3.483/5)
"""
import os
import sys
from pathlib import Path
import pytest
from fastapi.testclient import TestClient

CURRENT_DIR = os.path.dirname(os.path.abspath(__file__))
AI_SERVICE_DIR = os.path.abspath(os.path.join(CURRENT_DIR, ".."))
if AI_SERVICE_DIR not in sys.path:
    sys.path.insert(0, AI_SERVICE_DIR)

from server import app
from auth import get_internal_secret
from service import is_sandbox_v1_allowed

client = TestClient(app)
AUTH_HEADERS = {"X-Internal-Token": get_internal_secret()}


@pytest.fixture(autouse=True)
def setup_dev_env():
    """Đảm bảo môi trường mặc định là development trong suốt quá trình chạy test."""
    old_env = os.environ.get("ENV")
    old_allow = os.environ.get("ALLOW_SANDBOX_V1")
    os.environ["ENV"] = "development"
    yield
    if old_env is not None:
        os.environ["ENV"] = old_env
    else:
        os.environ.pop("ENV", None)
    if old_allow is not None:
        os.environ["ALLOW_SANDBOX_V1"] = old_allow
    else:
        os.environ.pop("ALLOW_SANDBOX_V1", None)


def test_itinerary_tier1_anchor():
    payload = {
        "fixed_restaurant_id": "prod_r_005870abd55c",
        "num_stops": 3,
        "start_time": "18:00",
        "sandbox_v1": True
    }
    res = client.post("/api/internal/itineraries/generate", json=payload, headers=AUTH_HEADERS)
    assert res.status_code == 200
    data = res.json()["data"]
    s1 = data["stops"][0]
    assert s1["is_fixed"] is True
    assert s1["restaurant_id"] == "prod_r_005870abd55c"
    assert data["total_stops"] in (2, 3)


def test_itinerary_tier2_osm_anchor():
    payload = {
        "fixed_restaurant_id": "osm_6127779185", # Can Gio
        "num_stops": 3,
        "start_time": "18:00",
        "sandbox_v1": True
    }
    res = client.post("/api/internal/itineraries/generate", json=payload, headers=AUTH_HEADERS)
    assert res.status_code == 200
    data = res.json()["data"]
    s1 = data["stops"][0]
    assert s1["is_fixed"] is True
    assert s1["restaurant_id"] == "osm_6127779185"
    assert data["total_stops"] == 2
    assert data["status"] == "OPTIMIZED_2_STOPS"
    assert s1["community_stars"] is None
    assert data["cost_status"] == "PARTIAL_PRICE_DATA"


def test_itinerary_regenerate_keeps_anchor():
    payload_init = {
        "fixed_restaurant_id": "prod_r_005870abd55c",
        "num_stops": 3,
        "sandbox_v1": True
    }
    res1 = client.post("/api/internal/itineraries/generate", json=payload_init, headers=AUTH_HEADERS)
    assert res1.status_code == 200
    data1 = res1.json()["data"]
    satellites1 = [s["restaurant_id"] for s in data1["stops"][1:]]

    payload_regen = {
        "fixed_restaurant_id": "prod_r_005870abd55c",
        "num_stops": 3,
        "exclude_ids": satellites1,
        "sandbox_v1": True
    }
    res2 = client.post("/api/internal/itineraries/generate", json=payload_regen, headers=AUTH_HEADERS)
    assert res2.status_code == 200
    data2 = res2.json()["data"]
    s1_regen = data2["stops"][0]
    satellites2 = [s["restaurant_id"] for s in data2["stops"][1:]]

    assert s1_regen["restaurant_id"] == "prod_r_005870abd55c"
    assert s1_regen["is_fixed"] is True
    if satellites2:
        assert all(s not in satellites2 for s in satellites1)


def test_feature_flag_security_unknown_and_production_env():
    # 1. Unknown / Empty environment: Sandbox phải OFF
    os.environ.pop("ENV", None)
    os.environ.pop("ENVIRONMENT", None)
    os.environ.pop("ALLOW_SANDBOX_V1", None)
    assert is_sandbox_v1_allowed() is False

    payload = {
        "fixed_restaurant_id": "osm_6127779185",
        "num_stops": 3,
        "sandbox_v1": True
    }
    res_unknown = client.post("/api/internal/itineraries/generate", json=payload, headers=AUTH_HEADERS)
    # Server từ chối sandbox -> fallback baseline (không có osm_6127779185 -> 404)
    assert res_unknown.status_code == 404

    # 2. Production environment: Sandbox phải OFF
    os.environ["ENV"] = "production"
    assert is_sandbox_v1_allowed() is False

    res_prod = client.post("/api/internal/itineraries/generate", json=payload, headers=AUTH_HEADERS)
    assert res_prod.status_code == 404

    # 3. Explicit server override: ALLOW_SANDBOX_V1=true
    os.environ["ALLOW_SANDBOX_V1"] = "true"
    assert is_sandbox_v1_allowed() is True

    res_allowed = client.post("/api/internal/itineraries/generate", json=payload, headers=AUTH_HEADERS)
    assert res_allowed.status_code == 200

    # Cleanup env
    os.environ.pop("ALLOW_SANDBOX_V1", None)
    os.environ.pop("ENV", None)


def test_bayesian_prior_calibration():
    """Kiểm tra điểm Bayesian trong Sandbox: bound chặt chẽ [0.0, 1.0], không bị thổi phồng vượt 1.0."""
    from sandbox_recommend import SandboxRecommendationEngine, Person
    import pandas as pd
    engine = SandboxRecommendationEngine()
    engine._load_data()
    t1_df = engine.df[engine.df['tier'] == 'tier_1_ranked']

    a = Person("An", (10.7769, 106.7009))
    b = Person("Binh", (10.7828, 106.6874))
    ranked = engine._rank_tier_1(t1_df, a, b, query="nhà hàng", budget=None, k=20)
    # Kiểm tra bayes_score của top 20
    assert len(ranked) > 0
    bayes_scores = [r["bayes_score"] for r in ranked]
    assert all(0.0 <= s <= 1.0 for s in bayes_scores)
    mean_bayes = sum(bayes_scores) / len(bayes_scores)
    # Giá trị trung bình của top ranked nằm trong khoảng hợp lý [0.50, 0.95] (thang điểm 10 quy đổi tương đương 5.0 - 9.5)
    assert 0.50 <= mean_bayes <= 0.95


def test_google_maps_universal_route_url_formatting():
    """Kiểm tra tạo link chỉ đường Google Maps Universal URL theo chuẩn chính thức:
    - 2 chặng: origin=Stop 1, destination=Stop 2 (không có waypoints).
    - 3 chặng: origin=Stop 1, destination=Stop 3, waypoints=Stop 2.
    - Fallback khi thiếu tọa độ: URL-encoded tên quán, quận, TP. Hồ Chí Minh.
    """
    from service import build_google_maps_route_url

    # 1. Hai chặng với tọa độ GPS
    stops_2 = [
        {"name": "Quán Nướng A", "district": "Quận 1", "latitude": 10.776900, "longitude": 106.700900},
        {"name": "Cà Phê B", "district": "Quận 1", "latitude": 10.778100, "longitude": 106.702500},
    ]
    url_2 = build_google_maps_route_url(stops_2)
    assert "https://www.google.com/maps/dir/?api=1" in url_2
    assert "origin=10.776900%2C106.700900" in url_2 or "origin=10.776900,106.700900" in url_2
    assert "destination=10.778100%2C106.702500" in url_2 or "destination=10.778100,106.702500" in url_2
    assert "waypoints" not in url_2

    # 2. Ba chặng với tọa độ GPS: Chặng 1 = origin, Chặng 2 = waypoints, Chặng 3 = destination
    stops_3 = [
        {"name": "Quán Ăn 1", "district": "Quận 1", "latitude": 10.776900, "longitude": 106.700900},
        {"name": "Cà Phê 2", "district": "Quận 1", "latitude": 10.778100, "longitude": 106.702500},
        {"name": "Kem 3", "district": "Quận 1", "latitude": 10.779500, "longitude": 106.704000},
    ]
    url_3 = build_google_maps_route_url(stops_3)
    assert "https://www.google.com/maps/dir/?api=1" in url_3
    assert "origin=10.776900,106.700900" in url_3 or "origin=10.776900%2C106.700900" in url_3
    assert "destination=10.779500,106.704000" in url_3 or "destination=10.779500%2C106.704000" in url_3
    assert "waypoints=10.778100,106.702500" in url_3 or "waypoints=10.778100%2C106.702500" in url_3

    # 3. Fallback khi thiếu tọa độ GPS (latitude = None)
    stops_fallback = [
        {"name": "Cơm Tấm Ba Ghiền", "district": "Phú Nhuận", "latitude": None, "longitude": None},
        {"name": "The Coffee House", "district": "Phú Nhuận", "latitude": None, "longitude": None},
    ]
    url_fallback = build_google_maps_route_url(stops_fallback)
    assert "https://www.google.com/maps/dir/?api=1" in url_fallback
    assert "C%C6%A1m+T%E1%BA%A5m+Ba+Ghi%E1%BB%81n" in url_fallback
    assert "The+Coffee+House" in url_fallback
