import json
import os
import sys
from unittest.mock import MagicMock, patch

import httpx
import pytest
from fastapi.testclient import TestClient

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from itinerary_refinement import (
    GroqItineraryProvider,
    extract_budget_vnd,
    extract_duration_minutes,
    extract_intent_heuristics,
    refine_itinerary_rule_based,
    sanitize_log_message,
    validate_and_ground_recommendations,
    itinerary_refinement_service,
)
from schemas import (
    ItineraryRefineRequest,
    RefinementCandidatePoi,
    RefinementLocationPoint,
    RefinementStopItem,
    RefinementTimelineSummary,
    RefinementBudgetSummary,
    ItineraryRefineResponse,
)
from server import app


def sample_request(
    query="Tui muốn đi date nhẹ nhàng khoảng 3 tiếng, thích cafe và chỗ ngắm cảnh, tổng tiền dưới 500k cho 2 người."
) -> ItineraryRefineRequest:
    return ItineraryRefineRequest(
        user_query=query,
        origin=RefinementLocationPoint(name="Bến Bạch Đằng", latitude=10.7719, longitude=106.7067),
        destination=RefinementLocationPoint(name="Hồ Con Rùa", latitude=10.7828, longitude=106.6958),
        current_stops=[
            RefinementStopItem(
                stop_id="stop-1",
                name="Nhà hàng Steak House",
                category="Nhà hàng",
                latitude=10.7750,
                longitude=106.7020,
                visit_duration_minutes=90,
                estimated_cost_vnd=650000,
                price_status="exact",
                opening_hours_raw="10:00 - 22:00",
                opening_hours_status="verified_open",
                order_index=0,
            ),
            RefinementStopItem(
                stop_id="stop-2",
                name="Quán Bar Rooftop",
                category="Bar/Pub",
                latitude=10.7780,
                longitude=106.7000,
                visit_duration_minutes=60,
                estimated_cost_vnd=300000,
                price_status="exact",
                opening_hours_raw="17:00 - 01:00",
                opening_hours_status="verified_open",
                order_index=1,
            ),
        ],
        candidate_pois=[
            RefinementCandidatePoi(
                poi_id="cand-cafe-1",
                name="The Workshop Coffee",
                category="Café/Dessert",
                latitude=10.7745,
                longitude=106.7035,
                rating=4.7,
                review_count=120,
                price_min=50000,
                price_max=120000,
                route_progress=0.3,
            ),
            RefinementCandidatePoi(
                poi_id="cand-view-2",
                name="Cà Phê Ngắm Cảnh Sông",
                category="Café/Dessert",
                latitude=10.7760,
                longitude=106.7050,
                rating=4.5,
                review_count=85,
                price_min=45000,
                price_max=90000,
                route_progress=0.5,
            ),
        ],
        timeline_summary=RefinementTimelineSummary(
            start_time="18:00",
            total_visit_minutes=150,
            total_duration_minutes=210,
            available_duration_minutes=180,
            time_constraint_status="exceeded_time",
        ),
        budget_summary=RefinementBudgetSummary(
            total_estimated_cost_vnd=950000,
            configured_budget_vnd=500000,
            budget_status="over_budget",
        ),
    )


# ================= Configuration & Model Resolution Tests =================

def test_default_model_is_configurable_groq_model(monkeypatch):
    monkeypatch.delenv("GROQ_MODEL", raising=False)
    client = GroqItineraryProvider(api_key="mock-key")
    assert client.primary_model == "openai/gpt-oss-20b"


def test_model_override_via_env(monkeypatch):
    monkeypatch.setenv("GROQ_MODEL", "custom-model-pro")
    client = GroqItineraryProvider(api_key="mock-key")
    assert client.primary_model == "custom-model-pro"


def test_api_key_configuration(monkeypatch):
    monkeypatch.setenv("GROQ_API_KEY", "groq-key")
    client = GroqItineraryProvider()
    assert client.api_key == "groq-key"


def test_missing_api_key_handling(monkeypatch):
    client = GroqItineraryProvider(api_key="")
    assert not client.is_available()
    assert client.call_generate_content("sys", "prompt") is None
    assert client.last_error_code == "KEY_MISSING"


def test_api_key_sanitization():
    url_with_secret = "https://example.com/api?key=AIzaSySecretKey12345&foo=bar"
    sanitized = sanitize_log_message(url_with_secret)
    assert "AIzaSySecretKey12345" not in sanitized
    assert "key=[REDACTED]" in sanitized

    header_with_secret = '{"x-goog-api-key": "secret-token-xyz"}'
    sanitized_header = sanitize_log_message(header_with_secret)
    assert "secret-token-xyz" not in sanitized_header
    assert "[REDACTED]" in sanitized_header


# ================= OpenAI Provider Error Handling Tests =================

def test_groq_provider_uses_chat_completions_json_schema():
    parsed = ItineraryRefineResponse(
        status="success", provider="groq", intent_analysis={},
        itinerary_assessment={"summary": "ok"}, recommendations=[]
    )
    fake_message = MagicMock(content=parsed.model_dump_json(), refusal=None)
    fake_choice = MagicMock(message=fake_message, finish_reason="stop")
    fake_response = MagicMock(choices=[fake_choice])
    fake_client = MagicMock()
    fake_client.chat.completions.create.return_value = fake_response
    client = GroqItineraryProvider(api_key="mock-key", client=fake_client)
    result = client.generate("developer", "user")
    assert result == parsed
    kwargs = fake_client.chat.completions.create.call_args.kwargs
    assert kwargs["model"] == "openai/gpt-oss-20b"
    assert kwargs["response_format"]["type"] == "json_schema"
    assert kwargs["response_format"]["json_schema"]["strict"] is True


def test_groq_provider_handles_missing_key():
    client = GroqItineraryProvider(api_key="")
    assert client.generate("developer", "user") is None
    assert client.last_error_code == "KEY_MISSING"


def test_groq_provider_handles_refusal():
    fake_message = MagicMock(content=None, refusal="unsafe")
    fake_choice = MagicMock(message=fake_message, finish_reason="stop")
    fake_response = MagicMock(choices=[fake_choice])
    fake_client = MagicMock()
    fake_client.chat.completions.create.return_value = fake_response
    client = GroqItineraryProvider(api_key="mock-key", client=fake_client)
    assert client.generate("developer", "user") is None
    assert client.last_error_code == "REFUSAL"


def test_groq_provider_rejects_malformed_json():
    fake_message = MagicMock(content="{not-json}", refusal=None)
    fake_choice = MagicMock(message=fake_message, finish_reason="stop")
    fake_client = MagicMock()
    fake_client.chat.completions.create.return_value = MagicMock(choices=[fake_choice])
    client = GroqItineraryProvider(api_key="mock-key", client=fake_client, max_retries=0)
    assert client.generate("developer", "user") is None
    assert client.last_error_code == "INVALID_RESPONSE"


def test_groq_provider_handles_authentication_error():
    error = RuntimeError("unauthorized")
    error.status_code = 401
    fake_client = MagicMock()
    fake_client.chat.completions.create.side_effect = error
    client = GroqItineraryProvider(api_key="mock-key", client=fake_client, max_retries=0)
    assert client.generate("developer", "user") is None
    assert client.last_error_code == "AUTHENTICATION_FAILED"


def test_groq_provider_handles_rate_limit_without_unbounded_retry():
    error = RuntimeError("rate limited")
    error.status_code = 429
    fake_client = MagicMock()
    fake_client.chat.completions.create.side_effect = error
    client = GroqItineraryProvider(api_key="mock-key", client=fake_client, max_retries=0)
    assert client.generate("developer", "user") is None
    assert client.last_error_code == "RATE_LIMIT_EXCEEDED"


def test_groq_provider_handles_timeout():
    fake_client = MagicMock()
    fake_client.chat.completions.create.side_effect = TimeoutError("timeout")
    client = GroqItineraryProvider(api_key="mock-key", client=fake_client, max_retries=0)
    assert client.generate("developer", "user") is None
    assert client.last_error_code == "REQUEST_TIMEOUT"


# ================= Natural Language Intent Tests =================

def test_intent_extraction_vietnamese():
    query = "Tụi tui muốn đi date nhẹ nhàng khoảng 3 tiếng, thích cafe và chỗ ngắm cảnh, tổng tiền dưới 500k cho hai người."
    intent = extract_intent_heuristics(query)

    assert "nhẹ nhàng" in intent.vibe
    assert intent.pace == "relaxed"
    assert "cafe" in intent.requested_categories
    assert "ngắm cảnh" in intent.requested_categories
    assert intent.max_budget_vnd == 500000
    assert intent.max_duration_minutes == 180


def test_intent_extraction_english():
    query = "I want a relaxing date with a coffee shop and scenic view within 2 hours, budget 1.5tr."
    intent = extract_intent_heuristics(query)

    assert "nhẹ nhàng" in intent.vibe or "view đẹp" in intent.vibe
    assert intent.pace == "relaxed"
    assert "cafe" in intent.requested_categories or "ngắm cảnh" in intent.requested_categories
    assert intent.max_duration_minutes == 120
    assert intent.max_budget_vnd == 1500000


def test_budget_parser_various_formats():
    assert extract_budget_vnd("khoảng 500k") == 500000
    assert extract_budget_vnd("tầm 350 nghìn") == 350000
    assert extract_budget_vnd("dưới 1 triệu") == 1000000
    assert extract_budget_vnd("1.5tr") == 1500000
    assert extract_budget_vnd("khoảng 200.000 vnđ") == 200000
    assert extract_budget_vnd("không giới hạn") is None


def test_duration_parser_various_formats():
    assert extract_duration_minutes("trong vòng 3 tiếng") == 180
    assert extract_duration_minutes("tầm 2h") == 120
    assert extract_duration_minutes("khoảng 90 phút") == 90
    assert extract_duration_minutes("4 hours") == 240
    assert extract_duration_minutes("thong thả") is None


# ================= Grounding & Anti-Hallucination Tests =================

def test_grounding_rejects_hallucinated_poi():
    req = sample_request()
    raw_recommendations = [
        {
            "type": "replace_stop",
            "target_stop_id": "stop-1",
            "target_stop_name": "Nhà hàng Steak House",
            "replacement_poi_id": "invented-fake-poi-999",
            "replacement_poi_name": "Quán Trà Ảo Giác",
            "reason": "Quán này rẻ hơn",
            "benefit": "Tiết kiệm tiền",
        },
        {
            "type": "replace_stop",
            "target_stop_id": "stop-2",
            "target_stop_name": "Quán Bar Rooftop",
            "replacement_poi_id": "cand-cafe-1",
            "replacement_poi_name": "The Workshop Coffee",
            "reason": "Đúng thể loại cafe",
            "benefit": "Phù hợp yêu cầu",
        },
    ]

    grounded = validate_and_ground_recommendations(
        raw_recommendations,
        req.current_stops,
        req.candidate_pois,
    )

    # Invented POI MUST be discarded!
    assert len(grounded) == 1
    assert grounded[0].replacement_poi_id == "cand-cafe-1"
    assert grounded[0].target_stop_id == "stop-2"
    assert grounded[0].requires_user_approval is True


def test_grounding_rejects_invalid_target_stop():
    req = sample_request()
    raw_recommendations = [
        {
            "type": "remove_stop",
            "target_stop_id": "non-existent-stop",
            "reason": "Bỏ điểm này",
            "benefit": "Tiết kiệm thời gian",
        }
    ]

    grounded = validate_and_ground_recommendations(
        raw_recommendations,
        req.current_stops,
        req.candidate_pois,
    )
    assert len(grounded) == 0


def test_grounding_allows_add_only_for_verified_unused_candidate():
    req = sample_request()
    grounded = validate_and_ground_recommendations([
        {
            "type": "add_stop",
            "replacement_poi_id": "cand-cafe-1",
            "reason": "Thêm cafe",
            "benefit": "Có thêm lựa chọn phù hợp",
        },
        {
            "type": "add_stop",
            "replacement_poi_id": "invented-poi",
            "reason": "Địa điểm mới",
            "benefit": "Không xác minh được",
        },
    ], req.current_stops, req.candidate_pois)
    assert len(grounded) == 1
    assert grounded[0].type == "add_stop"
    assert grounded[0].replacement_poi_id == "cand-cafe-1"
    assert grounded[0].requires_user_approval is True


def test_grounding_clamps_duration():
    req = sample_request()
    raw_recommendations = [
        {
            "type": "adjust_duration",
            "target_stop_id": "stop-1",
            "proposed_duration_minutes": 500,
            "reason": "Tăng giờ",
            "benefit": "Thong thả hơn",
        },
        {
            "type": "adjust_duration",
            "target_stop_id": "stop-2",
            "proposed_duration_minutes": 5,
            "reason": "Giảm giờ",
            "benefit": "Nhanh hơn",
        },
    ]

    grounded = validate_and_ground_recommendations(
        raw_recommendations,
        req.current_stops,
        req.candidate_pois,
    )
    assert len(grounded) == 2
    assert grounded[0].proposed_duration_minutes == 240
    assert grounded[1].proposed_duration_minutes == 15


# ================= Service & Fallback Engine Identification Tests =================

def test_service_with_mocked_groq_success():
    req = sample_request()

    gemini_json_payload = {
        "intent_analysis": {
            "vibe": ["nhẹ nhàng", "lãng mạn"],
            "pace": "relaxed",
            "max_budget_vnd": 500000,
            "max_duration_minutes": 180,
            "requested_categories": ["cafe", "ngắm cảnh"],
            "special_preferences": ["không đi quá xa"],
        },
        "itinerary_assessment": {
            "summary": "Lịch trình hiện tại đang vượt ngân sách (950k > 500k) và thời gian (3.5h > 3h). Cần điều chỉnh để buổi date nhẹ nhàng hơn.",
            "pace": "busy",
            "time_feasibility": "infeasible",
            "budget_feasibility": "over_budget",
            "issues": ["Vượt ngân sách", "Vượt thời gian"],
        },
        "recommendations": [
            {
                "type": "replace_stop",
                "target_stop_id": "stop-1",
                "target_stop_name": "Nhà hàng Steak House",
                "replacement_poi_id": "cand-cafe-1",
                "replacement_poi_name": "The Workshop Coffee",
                "reason": "Thay nhà hàng đắt tiền bằng quán cafe để vừa túi tiền và đúng sở thích cafe",
                "benefit": "Tiết kiệm 530.000đ và 45 phút",
                "trade_off": "Không ăn tối món steak",
                "requires_user_approval": True,
            }
        ],
    }

    mock_client = GroqItineraryProvider(api_key="mock-key", model="openai/gpt-oss-20b")
    with patch.object(mock_client, "is_available", return_value=True):
        with patch.object(mock_client, "call_generate_content", return_value=json.dumps(gemini_json_payload)):
            with patch.object(itinerary_refinement_service, "llm_client", mock_client):
                response = itinerary_refinement_service.refine_itinerary(req)

    assert response.status == "success"
    assert response.provider == "groq (openai/gpt-oss-20b)"
    assert response.intent_analysis.max_budget_vnd == 500000
    assert len(response.recommendations) == 1
    assert response.recommendations[0].type == "replace_stop"
    assert response.recommendations[0].replacement_poi_id == "cand-cafe-1"


def test_service_with_invalid_json_falls_back():
    req = sample_request()

    mock_client = GroqItineraryProvider(api_key="mock-key", model="openai/gpt-oss-20b")
    with patch.object(mock_client, "is_available", return_value=True):
        with patch.object(mock_client, "call_generate_content", return_value="NOT_VALID_JSON{"):
            with patch.object(itinerary_refinement_service, "llm_client", mock_client):
                response = itinerary_refinement_service.refine_itinerary(req)

    assert response.status == "success"
    assert response.provider == "rule_based_fallback"
    assert "Rule-Based" in (response.message or "")


def test_service_identifies_rule_based_fallback_when_groq_unavailable():
    req = sample_request()

    mock_client = GroqItineraryProvider(api_key="")
    with patch.object(mock_client, "is_available", return_value=False):
        with patch.object(itinerary_refinement_service, "llm_client", mock_client):
            response = itinerary_refinement_service.refine_itinerary(req)

    assert response.status == "success"
    assert response.provider == "rule_based_fallback"
    assert "GROQ_API_KEY chưa cấu hình" in (response.message or "")
    assert len(response.recommendations) >= 1


# ================= Internal Endpoint Authentication =================

def test_internal_endpoint_auth_and_execution(monkeypatch):
    monkeypatch.setenv("INTERNAL_API_SECRET", "test-secret-token")
    client = TestClient(app)

    req = sample_request()

    # Unauthorized request without header
    unauth_resp = client.post("/api/internal/itinerary-refine", json=req.model_dump(mode="json"))
    assert unauth_resp.status_code == 403

    # Authorized request with valid header
    auth_resp = client.post(
        "/api/internal/itinerary-refine",
        json=req.model_dump(mode="json"),
        headers={"X-Internal-Token": "test-secret-token"},
    )
    assert auth_resp.status_code == 200
    data = auth_resp.json()
    assert data["status"] == "success"
    assert "intent_analysis" in data
    assert "itinerary_assessment" in data
    assert "recommendations" in data
