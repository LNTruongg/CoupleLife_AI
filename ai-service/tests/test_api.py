"""Automated Tests cho FastAPI AI Service.

Bao gồm:
1. test_health_check: Kiểm tra endpoint /health trả về 200 và thông tin model/index.
2. test_recommend_missing_token: Bị từ chối (403) khi không có header X-Internal-Token.
3. test_recommend_invalid_token: Bị từ chối (403) khi token sai.
4. test_recommend_validation_empty_query: Lỗi 422 khi query rỗng.
5. test_recommend_validation_invalid_coordinates: Lỗi 422 khi tọa độ vượt giới hạn.
6. test_recommend_validation_query_too_long: Lỗi 422 khi query vượt 300 ký tự.
7. test_recommend_validation_invalid_budget: Lỗi 422 khi ngân sách âm hoặc quá nhỏ.
8. test_recommend_valid_request: Request hợp lệ trả về 200, danh sách items, scores và query_summary.
9. test_model_agnostic_manifest_validation: Kiểm tra tính năng chống nạp model sai kích thước vector.
"""
import os
import sys
import pytest
from fastapi.testclient import TestClient

# Thêm ai-service vào sys.path
CURRENT_DIR = os.path.dirname(os.path.abspath(__file__))
AI_SERVICE_DIR = os.path.abspath(os.path.join(CURRENT_DIR, ".."))
if AI_SERVICE_DIR not in sys.path:
    sys.path.insert(0, AI_SERVICE_DIR)

from auth import get_internal_secret
from embedding_provider import MockEmbeddingProvider, IncompatibleIndexError
from server import app


@pytest.fixture(scope="module")
def client():
    """Tạo TestClient với Lifespan event để khởi tạo warm-up đầy đủ."""
    with TestClient(app) as test_client:
        yield test_client


@pytest.fixture
def valid_payload():
    return {
        "query": "ăn tối lãng mạn dưới 800k cho 2 người ở Quận 1",
        "person_a": {
            "name": "Bạn An",
            "district": "Quận 1",
            "latitude": 10.7769,
            "longitude": 106.7009,
            "budget_max": 400000,
            "weights": {
                "couple_score": 0.4,
                "price_fit": 0.2,
                "distance_km": 0.2,
                "semantic_match": 0.2
            }
        },
        "person_b": {
            "name": "Bạn Bình",
            "district": "Bình Thạnh",
            "latitude": 10.8494,
            "longitude": 106.7537,
            "budget_max": 350000,
            "weights": {
                "couple_score": 0.3,
                "price_fit": 0.3,
                "distance_km": 0.2,
                "semantic_match": 0.2
            }
        },
        "limit": 5,
        "use_llm": False
    }


def test_health_check(client):
    """Test 1: GET /health trả về 200 và thông tin model, vector store."""
    response = client.get("/health")
    assert response.status_code == 200
    data = response.json()
    assert data["status"] == "healthy"
    assert "model" in data
    assert data["dimension"] == 1024
    assert data["index_loaded"] is True
    assert data["total_restaurants"] > 0


def test_recommend_missing_token(client, valid_payload):
    """Test 2: Thiếu header X-Internal-Token phải trả về 403 Forbidden."""
    response = client.post("/api/internal/recommend", json=valid_payload)
    assert response.status_code == 403
    data = response.json()
    assert data["status"] == "error"
    assert "Thiếu header xác thực" in data["message"]


def test_recommend_invalid_token(client, valid_payload):
    """Test 3: Token sai phải trả về 403 Forbidden."""
    response = client.post(
        "/api/internal/recommend",
        json=valid_payload,
        headers={"X-Internal-Token": "sai_mat_khau_hoan_toan"}
    )
    assert response.status_code == 403
    data = response.json()
    assert data["status"] == "error"
    assert "không hợp lệ" in data["message"]


def test_recommend_validation_empty_query(client, valid_payload):
    """Test 4: Query rỗng phải bị chặn ở tầng Pydantic (422)."""
    payload = valid_payload.copy()
    payload["query"] = "   "
    response = client.post(
        "/api/internal/recommend",
        json=payload,
        headers={"X-Internal-Token": get_internal_secret()}
    )
    assert response.status_code == 422
    data = response.json()
    assert data["error_code"] == "VALIDATION_FAILED"


def test_recommend_validation_invalid_coordinates(client, valid_payload):
    """Test 5: Vĩ độ > 90 hoặc < -90 phải bị chặn (422)."""
    payload = valid_payload.copy()
    payload["person_a"]["latitude"] = 105.0  # Vĩ độ hợp lệ chỉ từ -90 đến 90
    response = client.post(
        "/api/internal/recommend",
        json=payload,
        headers={"X-Internal-Token": get_internal_secret()}
    )
    assert response.status_code == 422
    data = response.json()
    assert data["error_code"] == "VALIDATION_FAILED"


def test_recommend_validation_query_too_long(client, valid_payload):
    """Test 6: Query vượt quá 300 ký tự phải bị từ chối (422)."""
    payload = valid_payload.copy()
    payload["query"] = "quán ăn lãng mạn " * 30  # > 400 ký tự
    response = client.post(
        "/api/internal/recommend",
        json=payload,
        headers={"X-Internal-Token": get_internal_secret()}
    )
    assert response.status_code == 422
    data = response.json()
    assert data["error_code"] == "VALIDATION_FAILED"


def test_recommend_validation_invalid_budget(client, valid_payload):
    """Test 7: Ngân sách âm hoặc quá nhỏ (<10k) phải bị từ chối (422)."""
    payload = valid_payload.copy()
    payload["person_a"]["budget_max"] = 500  # < 10,000đ
    response = client.post(
        "/api/internal/recommend",
        json=payload,
        headers={"X-Internal-Token": get_internal_secret()}
    )
    assert response.status_code == 422
    data = response.json()
    assert data["error_code"] == "VALIDATION_FAILED"


def test_recommend_valid_request(client, valid_payload):
    """Test 8: Request hợp lệ đầy đủ trả về 200 với danh sách quán và metadata chuẩn."""
    # 8a: Query có ghi rõ ngân sách (800k cho 2 người -> 400k/người)
    response = client.post(
        "/api/internal/recommend",
        json=valid_payload,
        headers={"X-Internal-Token": get_internal_secret()}
    )
    assert response.status_code == 200
    res = response.json()
    assert res["status"] == "success"

    data = res["data"]
    summary = data["query_summary"]
    assert "Quận 1" in summary["parsed_districts"]
    assert summary["shared_budget"] == 400000  # 800k / 2 người
    assert 0.0 <= summary["fairness_score"] <= 1.0

    items = data["items"]
    assert len(items) == 5
    first = items[0]
    assert first["rank"] == 1
    assert "restaurant_id" in first
    assert "name" in first
    assert 0.0 <= first["group_score"] <= 1.0
    assert first["food_score"] is not None
    assert first["date_score"] is not None
    assert len(first["highlight_aspects"]) > 0
    assert isinstance(first["explanation"], str) and len(first["explanation"]) > 0

    debug = data["debug_log"]
    assert "execution_time_ms" in debug
    assert debug["execution_time_ms"] > 0

    # 8b: Query không ghi ngân sách -> shared_budget lấy min(person_a, person_b) = 350,000
    payload_no_budget = valid_payload.copy()
    payload_no_budget["query"] = "ăn tối lãng mạn ở Quận 1"
    res_b = client.post(
        "/api/internal/recommend",
        json=payload_no_budget,
        headers={"X-Internal-Token": get_internal_secret()}
    )
    assert res_b.status_code == 200
    summary_b = res_b.json()["data"]["query_summary"]
    assert summary_b["shared_budget"] == 350000  # min(400k, 350k)


def test_model_agnostic_manifest_validation():
    """Test 9: Model-Agnostic manifest validator phát hiện và chặn mô hình sai số chiều vector."""
    wrong_provider = MockEmbeddingProvider(model_name="BAAI/bge-m3", dimension=768)

    with pytest.raises(IncompatibleIndexError) as exc_info:
        wrong_provider.validate_index_compatibility()

    assert "không khớp với model dimension" in str(exc_info.value)


def test_model_agnostic_manifest_validation_same_dim_different_model():
    """Test 10: Model-Agnostic manifest validator chặn mô hình CÙNG số chiều (1024) nhưng KHÁC tên mô hình."""
    different_model_provider = MockEmbeddingProvider(
        model_name="intfloat/multilingual-e5-large",  # Cùng 1024 dim nhưng khác vector space
        dimension=1024
    )

    with pytest.raises(IncompatibleIndexError) as exc_info:
        different_model_provider.validate_index_compatibility()

    assert "không tương thích với mô hình hiện tại" in str(exc_info.value)


def test_recommend_engine_internal_exception(client, valid_payload, monkeypatch):
    """Test 11: Khi AI Engine ném ngoại lệ nội bộ, service trả về 500 chuẩn và không lộ stack trace."""
    from unittest.mock import MagicMock
    import server

    def mock_broken_engine(*args, **kwargs):
        raise RuntimeError("Giả lập lỗi sập engine TOPSIS do dữ liệu bất thường.")

    monkeypatch.setattr(server, "execute_recommendation", mock_broken_engine)

    response = client.post(
        "/api/internal/recommend",
        json=valid_payload,
        headers={"X-Internal-Token": get_internal_secret()}
    )
    assert response.status_code == 500
    res = response.json()
    assert res["status"] == "error"
    assert "Lỗi xử lý thuật toán gợi ý" in res["message"] or "INTERNAL_SERVER_ERROR" in str(res)


def test_recommend_timeout_handling(client, valid_payload, monkeypatch):
    """Test 12: Khi tác vụ vượt quá REQUEST_TIMEOUT_SECONDS, service trả về 504 Gateway Timeout."""
    import time
    import server

    def mock_hanging_engine(*args, **kwargs):
        time.sleep(0.3)
        return {"status": "success"}

    monkeypatch.setattr(server, "REQUEST_TIMEOUT_SECONDS", 0.05)
    monkeypatch.setattr(server, "execute_recommendation", mock_hanging_engine)

    response = client.post(
        "/api/internal/recommend",
        json=valid_payload,
        headers={"X-Internal-Token": get_internal_secret()}
    )
    assert response.status_code == 504
    res = response.json()
    assert res["status"] == "error"
    assert "vượt quá giới hạn cho phép" in res["message"]


def test_recommend_enriched_fields_phase1a(client, valid_payload):
    """Test 13 (Phase 1A): Bổ sung 6 trường dữ liệu đầy đủ vào Recommendation API."""
    response = client.post(
        "/api/internal/recommend",
        json=valid_payload,
        headers={"X-Internal-Token": get_internal_secret()}
    )
    assert response.status_code == 200
    res = response.json()
    items = res["data"]["items"]
    assert len(items) > 0

    for it in items:
        # 1. Tọa độ (nếu có phải hợp lệ)
        if it["latitude"] is not None:
            assert isinstance(it["latitude"], (int, float))
            assert -90.0 <= it["latitude"] <= 90.0
        if it["longitude"] is not None:
            assert isinstance(it["longitude"], (int, float))
            assert -180.0 <= it["longitude"] <= 180.0

        # 2. Điểm sao cộng đồng (nếu có phải từ 1.0 đến 5.0)
        if it["community_stars"] is not None:
            assert isinstance(it["community_stars"], (int, float))
            assert 1.0 <= it["community_stars"] <= 5.0

        # 3. Số lượt review (phải là số nguyên không âm)
        assert isinstance(it["review_count"], int)
        assert it["review_count"] >= 0

        # 4. Giờ mở cửa
        if it["opening_hours"] is not None:
            assert isinstance(it["opening_hours"], str)
            assert len(it["opening_hours"]) > 0

        # 5. Phân loại quán
        if it["category"] is not None:
            assert isinstance(it["category"], str)
            assert len(it["category"]) > 0


def test_community_stars_no_bayes_fallback_phase1a():
    """Test 14 (Phase 1A): Tuyệt đối không dùng bayes_rating làm fallback cho community_stars."""
    from service import load_restaurant_metadata
    from ranker import load_candidates
    import pandas as pd

    metadata = load_restaurant_metadata()
    cand = load_candidates()

    # Tìm các quán có n_reviews == 0 hoặc rating_mean là NaN
    zero_or_nan_mask = cand["rating_mean"].isna() | (cand["n_reviews"] == 0)
    zero_or_nan_ids = cand.loc[zero_or_nan_mask, "restaurant_id"].tolist()

    assert len(zero_or_nan_ids) > 0, "Phải có ít nhất 1 quán thiếu rating_mean hoặc 0 review trong dataset."

    for rid in zero_or_nan_ids[:10]:
        item_meta = metadata[rid]
        # Bắt buộc community_stars phải là None, KHÔNG ĐƯỢC bằng bayes_rating
        assert item_meta["community_stars"] is None, f"Quán {rid} không có rating thật thì community_stars phải là None."

    # Với các quán có rating_mean hợp lệ và n_reviews > 0:
    valid_mask = cand["rating_mean"].notna() & (cand["n_reviews"] > 0)
    for _, r in cand[valid_mask].head(10).iterrows():
        rid = r["restaurant_id"]
        expected_stars = round(float(r["rating_mean"]) / 2.0, 1)
        assert metadata[rid]["community_stars"] == expected_stars, f"Quán {rid} tính sao chưa đúng."


def test_ranking_order_preservation_phase1a(client, valid_payload):
    """Test 15 (Phase 1A): Bổ sung trường dữ liệu không làm xáo trộn thứ tự ranking TOPSIS gốc."""
    from ranker import Person
    from recommend import recommend

    # Chạy hàm recommend gốc
    w_a = valid_payload["person_a"].get("weights", {})
    w_b = valid_payload["person_b"].get("weights", {})
    a = Person(valid_payload["person_a"]["name"], (valid_payload["person_a"]["latitude"], valid_payload["person_a"]["longitude"]), valid_payload["person_a"]["budget_max"], weights=w_a)
    b = Person(valid_payload["person_b"]["name"], (valid_payload["person_b"]["latitude"], valid_payload["person_b"]["longitude"]), valid_payload["person_b"]["budget_max"], weights=w_b)
    core_res = recommend(valid_payload["query"], a, b, k=valid_payload["limit"], use_llm=False)
    core_ids = [it["restaurant_id"] for it in core_res["items"]]

    # Chạy qua FastAPI
    response = client.post(
        "/api/internal/recommend",
        json=valid_payload,
        headers={"X-Internal-Token": get_internal_secret()}
    )
    api_items = response.json()["data"]["items"]
    api_ids = [it["restaurant_id"] for it in api_items]

    # Kiểm tra thứ tự và danh sách ID phải khớp 100%
    assert api_ids == core_ids, f"Thứ tự ranking bị xáo trộn! Core={core_ids}, API={api_ids}"


# ================= Phase 1B Tests: Itinerary Planning Engine =================

def test_generate_itinerary_3_stops_phase1b(client):
    """Test 16 (Phase 1B): Sinh lịch trình 3 chặng thành công, quán chính cố định, không trùng ID."""
    fixed_id = "r_891fa1188665"  # The Laban - Cafe & Homestay
    payload = {
        "fixed_restaurant_id": fixed_id,
        "num_stops": 3,
        "date": "2026-11-04",
        "start_time": "18:00",
        "total_budget_couple": 1000000
    }
    response = client.post(
        "/api/internal/itineraries/generate",
        json=payload,
        headers={"X-Internal-Token": get_internal_secret()}
    )
    assert response.status_code == 200
    res = response.json()
    assert res["status"] == "success"
    data = res["data"]
    assert data["total_stops"] == 3
    stops = data["stops"]
    assert len(stops) == 3

    # 1. Quán chính cố định ở Stop 1
    assert stops[0]["restaurant_id"] == fixed_id
    assert stops[0]["is_fixed"] is True
    assert stops[1]["is_fixed"] is False
    assert stops[2]["is_fixed"] is False

    # 2. Không có ID trùng lặp trong lịch trình
    ids = [s["restaurant_id"] for s in stops]
    assert len(set(ids)) == 3, f"Phát hiện trùng ID trong lịch trình: {ids}"

    # 3. Thứ tự và thời gian hợp lý
    assert stops[0]["stop_order"] == 1
    assert stops[1]["stop_order"] == 2
    assert stops[2]["stop_order"] == 3
    assert stops[0]["scheduled_start_time"] == "18:00"

    # 4. Google Maps URLs
    for s in stops:
        assert "google.com/maps" in s["google_maps_place_url"]
    assert "google.com/maps/dir" in data["google_maps_full_route_url"]
    assert "waypoints=" in data["google_maps_full_route_url"]

    # 5. Khoảng cách Haversine và ghi chú phân biệt
    assert data["total_haversine_distance_km"] is not None
    assert "đường chim bay" in data["distance_notes"]


def test_generate_itinerary_2_stops_phase1b(client):
    """Test 17 (Phase 1B): Sinh lịch trình 2 chặng thành công."""
    fixed_id = "r_891fa1188665"
    payload = {
        "fixed_restaurant_id": fixed_id,
        "num_stops": 2,
        "start_time": "19:00",
    }
    response = client.post(
        "/api/internal/itineraries/generate",
        json=payload,
        headers={"X-Internal-Token": get_internal_secret()}
    )
    assert response.status_code == 200
    data = response.json()["data"]
    assert data["total_stops"] == 2
    assert len(data["stops"]) == 2
    assert data["stops"][0]["is_fixed"] is True
    assert data["stops"][1]["is_fixed"] is False
    assert data["stops"][0]["restaurant_id"] != data["stops"][1]["restaurant_id"]


def test_itinerary_regeneration_exclude_ids_phase1b(client):
    """Test 18 (Phase 1B): Gợi ý lại (regenerate) giữ nguyên quán chính và tránh lặp lại các điểm vừa đề xuất."""
    fixed_id = "r_891fa1188665"
    payload_1 = {
        "fixed_restaurant_id": fixed_id,
        "num_stops": 3,
        "start_time": "18:00",
    }
    res1 = client.post(
        "/api/internal/itineraries/generate",
        json=payload_1,
        headers={"X-Internal-Token": get_internal_secret()}
    ).json()["data"]

    stop2_orig = res1["stops"][1]["restaurant_id"]
    stop3_orig = res1["stops"][2]["restaurant_id"]

    # Gợi ý lại và loại trừ 2 quán đã đề xuất
    payload_2 = {
        "fixed_restaurant_id": fixed_id,
        "num_stops": 3,
        "start_time": "18:00",
        "exclude_ids": [stop2_orig, stop3_orig]
    }
    res2 = client.post(
        "/api/internal/itineraries/generate",
        json=payload_2,
        headers={"X-Internal-Token": get_internal_secret()}
    ).json()["data"]

    # Quán chính luôn giữ nguyên
    assert res2["stops"][0]["restaurant_id"] == fixed_id
    # Các chặng bổ sung không được trùng với các ID đã exclude
    assert res2["stops"][1]["restaurant_id"] not in [stop2_orig, stop3_orig]
    assert res2["stops"][2]["restaurant_id"] not in [stop2_orig, stop3_orig]


def test_itinerary_non_existent_fixed_id_phase1b(client):
    """Test 19 (Phase 1B): Xử lý an toàn khi fixed_restaurant_id không tồn tại (404 Not Found)."""
    payload = {
        "fixed_restaurant_id": "r_non_existent_99999",
        "num_stops": 3
    }
    response = client.post(
        "/api/internal/itineraries/generate",
        json=payload,
        headers={"X-Internal-Token": get_internal_secret()}
    )
    assert response.status_code == 404
    res = response.json()
    assert res["status"] == "error"
    assert "Không tìm thấy" in res["message"]


def test_itinerary_unauthorized_token_phase1b(client):
    """Test 20 (Phase 1B): Bảo vệ endpoint nội bộ bằng X-Internal-Token (403 Forbidden)."""
    payload = {
        "fixed_restaurant_id": "r_891fa1188665",
        "num_stops": 3
    }
    # Không truyền header token
    response_no_token = client.post("/api/internal/itineraries/generate", json=payload)
    assert response_no_token.status_code == 403

    # Truyền sai token
    response_bad_token = client.post(
        "/api/internal/itineraries/generate",
        json=payload,
        headers={"X-Internal-Token": "wrong-secret-token"}
    )
    assert response_bad_token.status_code == 403


def test_itinerary_timeout_handling_phase1b(client, monkeypatch):
    """Test 21 (Phase 1B): Xử lý timeout an toàn (504 Gateway Timeout) khi sinh lịch trình."""
    import time
    import server

    def mock_hanging_itinerary(*args, **kwargs):
        time.sleep(0.3)
        return {"status": "success"}

    monkeypatch.setattr(server, "REQUEST_TIMEOUT_SECONDS", 0.05)
    monkeypatch.setattr(server, "generate_itinerary", mock_hanging_itinerary)

    payload = {
        "fixed_restaurant_id": "r_891fa1188665",
        "num_stops": 3
    }
    response = client.post(
        "/api/internal/itineraries/generate",
        json=payload,
        headers={"X-Internal-Token": get_internal_secret()}
    )
    assert response.status_code == 504
    res = response.json()
    assert res["status"] == "error"
    assert "vượt quá giới hạn cho phép" in res["message"]


# ================= Phase 1B Refinement: 9 Business Quality Scenarios =================

def test_business_scenario_1_cafe_to_meal(client):
    """Test 22 (Refinement 1): Quán chính cố định là Cafe -> Chặng 2 phải là Bữa ăn chính (MAIN_MEAL)."""
    payload = {
        "fixed_restaurant_id": "r_891fa1188665",  # The Laban (Café/Dessert)
        "num_stops": 3
    }
    res = client.post(
        "/api/internal/itineraries/generate",
        json=payload,
        headers={"X-Internal-Token": get_internal_secret()}
    ).json()["data"]
    assert res["stops"][0]["stop_role"] == "COFFEE_CHAT"
    assert res["stops"][1]["stop_role"] == "MAIN_MEAL"
    assert res["stops"][1]["place_category"] in ["Nhà hàng", "Quán ăn", "Ăn chay", "Sang trọng"]


def test_business_scenario_2_restaurant_to_coffee(client):
    """Test 23 (Refinement 2): Quán chính cố định là Nhà hàng -> Chặng 2 phải là Cà phê trò chuyện (COFFEE_CHAT)."""
    payload = {
        "fixed_restaurant_id": "r_005870abd55c",  # Gogi House (Nhà hàng)
        "num_stops": 3
    }
    res = client.post(
        "/api/internal/itineraries/generate",
        json=payload,
        headers={"X-Internal-Token": get_internal_secret()}
    ).json()["data"]
    assert res["stops"][0]["stop_role"] == "MAIN_MEAL"
    assert res["stops"][1]["stop_role"] == "COFFEE_CHAT"
    assert res["stops"][1]["place_category"] in ["Café/Dessert", "Tiệm bánh"]


def test_business_scenario_3_no_forced_chillwalk(client):
    """Test 24 (Refinement 3): Tuyệt đối không gắn nhãn quán ăn là CHILL_WALK, chặng 3 phải là CHILL_BAR hoặc LIGHT_DESSERT nếu có."""
    payload = {
        "fixed_restaurant_id": "r_891fa1188665",
        "num_stops": 3
    }
    res = client.post(
        "/api/internal/itineraries/generate",
        json=payload,
        headers={"X-Internal-Token": get_internal_secret()}
    ).json()["data"]
    for s in res["stops"]:
        assert s["stop_role"] != "CHILL_WALK"
        assert "cá viên" not in s["name"].lower()
    if len(res["stops"]) == 3:
        assert res["stops"][2]["stop_role"] in ["CHILL_BAR", "LIGHT_DESSERT"]


def test_business_scenario_4_budget_limit_2_stops(client):
    """Test 25 (Refinement 4): Ngân sách hạn chế chỉ đủ 2 chặng -> Dừng ở 2 chặng tối ưu, không vượt ngân sách."""
    payload = {
        "fixed_restaurant_id": "r_005870abd55c",
        "num_stops": 3,
        "total_budget_couple": 500000
    }
    res = client.post(
        "/api/internal/itineraries/generate",
        json=payload,
        headers={"X-Internal-Token": get_internal_secret()}
    ).json()["data"]
    assert res["total_stops"] == 2
    assert res["status"] == "OPTIMIZED_2_STOPS"
    assert res["total_cost_couple_estimated"] <= 500000
    assert res["cost_status"] == "VERIFIED_WITHIN_BUDGET"


def test_business_scenario_5_missing_price_partial_status(client):
    """Test 26 (Refinement 5): Địa điểm thiếu giá -> Báo rõ PARTIAL_PRICE_DATA, không cam kết budget ảo."""
    from service import load_restaurant_metadata
    meta = load_restaurant_metadata()
    no_price_rid = next(rid for rid, cand in meta.items() if cand.get("price_min") is None)

    payload = {
        "fixed_restaurant_id": no_price_rid,
        "num_stops": 2
    }
    res = client.post(
        "/api/internal/itineraries/generate",
        json=payload,
        headers={"X-Internal-Token": get_internal_secret()}
    ).json()["data"]
    assert res["cost_status"] == "PARTIAL_PRICE_DATA"
    assert "không có dữ liệu giá niêm yết" in res["cost_notes"]


def test_business_scenario_6_hours_compatibility_statuses(client):
    """Test 27 (Refinement 6): Phân loại độ tương thích giờ mở cửa và xử lý mở qua đêm."""
    from service import check_hours_compatibility
    st1, _, ok1 = check_hours_compatibility("17:00 - 02:00", "21:00", "22:30")
    st2, _, ok2 = check_hours_compatibility("07:00 - 17:00", "19:00", "20:30")
    st3, _, ok3 = check_hours_compatibility(None, "18:00", "19:30")
    assert st1 == "COMPATIBLE" and ok1 is True
    assert st2 == "POTENTIAL_CONFLICT" and ok2 is False
    assert st3 == "UNKNOWN_OR_UNPARSED" and ok3 is False


def test_business_scenario_7_prevent_back_to_back_heavy_meals(client):
    """Test 28 (Refinement 7): Ngăn chặn 2 quán cùng thể loại nặng liên tiếp (không 2 bữa ăn nặng liên tiếp)."""
    payload = {
        "fixed_restaurant_id": "r_005870abd55c",
        "num_stops": 3
    }
    res = client.post(
        "/api/internal/itineraries/generate",
        json=payload,
        headers={"X-Internal-Token": get_internal_secret()}
    ).json()["data"]
    roles = [s["stop_role"] for s in res["stops"]]
    for i in range(len(roles) - 1):
        assert not (roles[i] == "MAIN_MEAL" and roles[i+1] == "MAIN_MEAL")


def test_business_scenario_8_couple_personalization(client):
    """Test 29 (Refinement 8): Tiếp nhận context cặp đôi và ghi nhận ghi chú cá nhân hóa rõ ràng."""
    payload = {
        "fixed_restaurant_id": "r_891fa1188665",
        "num_stops": 2,
        "query": "hẹn hò lãng mạn yên tĩnh ở Quận 1",
        "target_vibes": ["lãng mạn", "yên tĩnh"],
        "person_a": {
            "name": "Hoàng",
            "district": "Quận 1",
            "latitude": 10.7769,
            "longitude": 106.7009,
            "budget_max": 400000
        },
        "person_b": {
            "name": "Mai",
            "district": "Quận 3",
            "latitude": 10.7833,
            "longitude": 106.6850,
            "budget_max": 350000
        }
    }
    res = client.post(
        "/api/internal/itineraries/generate",
        json=payload,
        headers={"X-Internal-Token": get_internal_secret()}
    ).json()["data"]
    assert "Hoàng" in res["couple_personalization_notes"]
    assert "Mai" in res["couple_personalization_notes"]
    assert "lãng mạn" in res["couple_personalization_notes"]


def test_business_scenario_9_regenerate_preserves_fixed_avoids_duplicates(client):
    """Test 30 (Refinement 9): Gợi ý lại giữ nguyên quán cố định và loại bỏ triệt để các ID cũ."""
    fixed_id = "r_891fa1188665"
    payload1 = {"fixed_restaurant_id": fixed_id, "num_stops": 2}
    res1 = client.post(
        "/api/internal/itineraries/generate",
        json=payload1,
        headers={"X-Internal-Token": get_internal_secret()}
    ).json()["data"]
    stop2_id = res1["stops"][1]["restaurant_id"]

    payload2 = {
        "fixed_restaurant_id": fixed_id,
        "num_stops": 2,
        "exclude_ids": [stop2_id]
    }
    res2 = client.post(
        "/api/internal/itineraries/generate",
        json=payload2,
        headers={"X-Internal-Token": get_internal_secret()}
    ).json()["data"]
    assert res2["stops"][0]["restaurant_id"] == fixed_id
    assert res2["stops"][1]["restaurant_id"] != stop2_id


def test_sandbox_v1_two_tier_api_integration(client, monkeypatch):
    """Test 31: Development integration for Sandbox V1 Two-Tier Engine via FastAPI."""
    monkeypatch.setenv("ENV", "test")
    payload = {
        "query": "quán ăn tối lãng mạn",
        "person_a": {"name": "An", "latitude": 10.7769, "longitude": 106.7009, "budget_max": 200000},
        "person_b": {"name": "Bình", "latitude": 10.7828, "longitude": 106.6874, "budget_max": 200000},
        "limit": 6,
        "sandbox_v1": True
    }
    resp = client.post(
        "/api/internal/recommend",
        json=payload,
        headers={"X-Internal-Token": get_internal_secret()}
    )
    assert resp.status_code == 200
    data = resp.json()["data"]
    items = data["items"]
    assert len(items) > 0

    # Check Tier 1 vs Tier 2 presence
    tiers = [it.get("tier") for it in items]
    assert "tier_1_ranked" in tiers
    assert "tier_2_discovery" in tiers

    # Check fairness coordinates reported
    for it in items:
        assert it.get("geo_dist_km") is not None
        assert "distance_a_km" in it["geo_dist_km"]
        assert "distance_b_km" in it["geo_dist_km"]
        assert "max_distance_km" in it["geo_dist_km"]
        assert "distance_imbalance_km" in it["geo_dist_km"]

    # Check Tier 2 has null price and transparent notice
    t2_items = [it for it in items if it.get("tier") == "tier_2_discovery"]
    for t2 in t2_items:
        assert t2["price_min"] is None
        assert t2["price_max"] is None
        assert t2["community_stars"] is None
        assert t2["review_count"] == 0
        assert "Chưa" in (t2.get("price_status") or "")
        assert "Chưa có đánh giá cộng đồng" in (t2.get("rating_status") or "")


def test_community_stars_never_exceeds_five_and_converts_correctly(client, valid_payload, monkeypatch):
    """Kiểm tra nghiêm ngặt: community_stars không bao giờ vượt quá 5.0, quy đổi đúng từ thang 10 sang thang 5."""
    monkeypatch.setenv("ENV", "test")
    monkeypatch.setenv("ALLOW_SANDBOX_V1", "true")
    payload = valid_payload.copy()
    payload["sandbox_v1"] = True
    payload["limit"] = 10

    resp = client.post(
        "/api/internal/recommend",
        json=payload,
        headers={"X-Internal-Token": get_internal_secret()}
    )
    assert resp.status_code == 200
    items = resp.json()["data"]["items"]
    assert len(items) > 0

    checked_at_least_one_star = False
    for it in items:
        stars = it.get("community_stars")
        revs = it.get("review_count", 0)

        if stars is not None:
            # Tuyệt đối không bao giờ vượt quá 5.0 sao
            assert 1.0 <= stars <= 5.0, f"Quán {it['name']} có điểm sao {stars} không thuộc thang [1.0, 5.0]!"
            assert revs > 0, f"Quán {it['name']} có điểm sao {stars} nhưng review_count lại bằng {revs}!"
            checked_at_least_one_star = True

            # Kiểm tra trường hợp quán có điểm gốc 8.8 thì quy đổi phải là 4.4
            if "Maison Mận-Đỏ" in it["name"]:
                assert stars == 4.4, f"Maison Mận-Đỏ phải có community_stars = 4.4 (quy đổi từ 8.8/10), nhưng lại là {stars}"
        else:
            # Khi không có rating, review_count phải = 0 hoặc là quán discovery
            assert revs == 0 or it.get("tier") == "tier_2_discovery"

    assert checked_at_least_one_star, "Cần có ít nhất 1 quán có điểm sao hợp lệ trong kết quả gợi ý Tier 1."
