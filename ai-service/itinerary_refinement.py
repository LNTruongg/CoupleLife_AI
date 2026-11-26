"""AI-Powered Natural Language Itinerary Refinement Service for Route-Based Itineraries.

Provides:
- Groq LLM integration with automatic model fallback
- Natural language intent extraction (Vietnamese & English)
- Grounded itinerary assessment & structured recommendations
- Anti-hallucination validation ensuring replacement POIs exist in candidate list
- Deterministic rule-based fallback when LLM is unavailable or unconfigured
"""
import json
import logging
import os
import re

from typing import Any, Dict, List, Optional, Set

import config as cfg
from groq_itinerary_provider import GroqItineraryProvider
from service import haversine_distance_km, load_restaurant_metadata
from schemas import (
    ItineraryRefineRequest,
    ItineraryRefineResponse,
    RefinementAssessment,
    RefinementCandidatePoi,
    RefinementIntentAnalysis,
    RefinementRecommendation,
    RefinementStopItem,
)

logger = logging.getLogger("itinerary_refinement")


# ================= Natural Language Intent Extractor =================

VIBE_KEYWORDS = {
    "lãng mạn": ["lãng mạn", "romantic", "tình cảm", "date", "hò hẹn"],
    "nhẹ nhàng": ["nhẹ nhàng", "relaxing", "chill", "thư giãn", "thong thả", "thư thái"],
    "yên tĩnh": ["yên tĩnh", "quiet", "peaceful", "trầm lắng", "không ồn ào"],
    "náo nhiệt": ["náo nhiệt", "vui vẻ", "sôi động", "lively", "vibrant", "đông vui"],
    "view đẹp": ["ngắm cảnh", "view đẹp", "view sông", "view hoàng hôn", "scenic", "rooftop", "chụp hình", "sống ảo"],
    "ấm cúng": ["ấm cúng", "cozy", "gần gũi", "mộc mạc"],
    "sang trọng": ["sang trọng", "luxury", "fine dining", "cao cấp"],
}

CATEGORY_KEYWORDS = {
    "cafe": ["cafe", "cà phê", "coffee", "trà sữa", "tea"],
    "nhà hàng": ["ăn tối", "nhà hàng", "quán ăn", "dinner", "ẩm thực", "restaurant", "ăn uống"],
    "ngắm cảnh": ["ngắm cảnh", "chụp hình", "dạo phố", "sightseeing", "scenic", "công viên", "hồ"],
    "bar": ["bar", "pub", "cocktail", "chill bar", "lounge"],
    "tráng miệng": ["tráng miệng", "dessert", "bánh ngọt", "kem", "ice cream"],
}


def extract_budget_vnd(query: str) -> Optional[int]:
    """Trích xuất ngân sách VNĐ từ câu tự nhiên (VD: 500k, 500.000, 1 triệu, 1.5tr)."""
    text = query.lower()
    # Triệu / tr
    trieu_match = re.search(r"(\d+(?:[.,]\d+)?)\s*(?:triệu|trieu|tr)\b", text)
    if trieu_match:
        val_str = trieu_match.group(1).replace(",", ".")
        try:
            return int(float(val_str) * 1_000_000)
        except ValueError:
            pass

    # k / nghìn / ngàn
    k_match = re.search(r"(\d+)\s*(?:k|nghìn|nghin|ngàn|ngan)\b", text)
    if k_match:
        try:
            return int(k_match.group(1)) * 1_000
        except ValueError:
            pass

    # Dạng số đầy đủ: 500.000, 500,000, 500000 vnđ
    full_match = re.search(r"(\d{1,3}(?:[.,]\d{3})+|\d{5,8})\s*(?:vnđ|vnd|đ|d)?\b", text)
    if full_match:
        digits = re.sub(r"[^\d]", "", full_match.group(1))
        if digits:
            try:
                val = int(digits)
                if val >= 10_000:
                    return val
            except ValueError:
                pass

    return None


def extract_duration_minutes(query: str) -> Optional[int]:
    """Trích xuất thời gian tối đa bằng phút từ câu tự nhiên (VD: 3 tiếng, 3h, 2 giờ, 90 phút)."""
    text = query.lower()
    # Giờ / tiếng / h
    hour_match = re.search(r"(\d+(?:[.,]\d+)?)\s*(?:tiếng|tieng|giờ|gio|h|hours?)\b", text)
    if hour_match:
        val_str = hour_match.group(1).replace(",", ".")
        try:
            return int(float(val_str) * 60)
        except ValueError:
            pass

    # Phút / mins
    min_match = re.search(r"(\d+)\s*(?:phút|phut|min|mins|minutes?)\b", text)
    if min_match:
        try:
            return int(min_match.group(1))
        except ValueError:
            pass

    return None


def extract_intent_heuristics(query: str) -> RefinementIntentAnalysis:
    """Trích xuất ý định người dùng bằng heuristic từ vựng tiếng Việt / tiếng Anh."""
    q_lower = query.lower()
    detected_vibes: List[str] = []
    for vibe_label, keywords in VIBE_KEYWORDS.items():
        if any(kw in q_lower for kw in keywords):
            detected_vibes.append(vibe_label)

    detected_categories: List[str] = []
    for cat_label, keywords in CATEGORY_KEYWORDS.items():
        if any(kw in q_lower for kw in keywords):
            detected_categories.append(cat_label)

    # Pace
    pace = "balanced"
    if any(w in q_lower for w in ["nhẹ nhàng", "thư thả", "chậm", "chill", "relaxing", "giảm bớt", "ít điểm"]):
        pace = "relaxed"
    elif any(w in q_lower for w in ["nhanh", "gấp", "nhiều điểm", "fast", "packed"]):
        pace = "fast"

    special_preferences: List[str] = []
    if any(w in q_lower for w in ["đừng đi quá xa", "không đi quá xa", "gần đường", "gần lộ trình", "hạn chế vòng vèo", "backtracking"]):
        special_preferences.append("hạn chế đi xa / thuận đường")
    if any(w in q_lower for w in ["tiết kiệm", "rẻ", "hợp túi tiền", "không quá đắt", "affordable"]):
        special_preferences.append("tiết kiệm chi phí")

    return RefinementIntentAnalysis(
        vibe=detected_vibes,
        pace=pace,
        max_budget_vnd=extract_budget_vnd(query),
        max_duration_minutes=extract_duration_minutes(query),
        requested_categories=detected_categories,
        special_preferences=special_preferences,
    )


# ================= Smart Intent-Matching Candidate Retrieval =================

def retrieve_intent_matching_candidates(
    query: str,
    origin_lat: Optional[float],
    origin_lon: Optional[float],
    dest_lat: Optional[float],
    dest_lon: Optional[float],
    current_stops: Optional[List[RefinementStopItem]] = None,
    existing_candidates: Optional[List[RefinementCandidatePoi]] = None,
    limit: int = 5,
) -> List[RefinementCandidatePoi]:
    """Tìm kiếm thông minh các ứng viên từ 853 quán ăn sạch khớp ý định món ăn/trải nghiệm và gần lộ trình."""
    q = query.lower()

    food_terms = [
        "bánh canh cua", "bánh canh", "sushi", "sashimi", "bún bò", "phở", "cơm tấm",
        "lẩu", "nướng", "bbq", "hải sản", "ốc", "pizza", "pasta", "mì ý", "dimsum",
        "bánh xèo", "bún đậu", "hủ tiếu", "bò né", "steak", "gà rán", "trà sữa", "cafe",
        "cà phê", "coffee", "bánh ngọt", "dessert", "kem", "chè", "bar", "cocktail", "pub",
    ]
    vibe_terms = {
        "ngắm hoàng hôn": ["hoàng hôn", "sunset", "view sông", "rooftop"],
        "view đẹp": ["view đẹp", "view sông", "scenic", "rooftop", "ngắm cảnh"],
        "lãng mạn": ["lãng mạn", "romantic", "ấm cúng", "cozy"],
        "yên tĩnh": ["yên tĩnh", "quiet", "peaceful", "trầm lắng"],
    }

    matched_food = [term for term in food_terms if term in q]
    matched_vibes = []
    for vibe_label, terms in vibe_terms.items():
        if any(t in q for t in terms):
            matched_vibes.extend(terms)

    is_search_intent = bool(
        matched_food
        or matched_vibes
        or any(w in q for w in ["thêm", "muốn", "tìm", "đổi", "ghé", "quán", "ăn", "uống", "ưu tiên"])
    )
    if not is_search_intent:
        return []

    existing_ids = {c.poi_id for c in (existing_candidates or [])}
    current_ids = {s.stop_id for s in (current_stops or [])}
    current_names = {s.name.strip().lower() for s in (current_stops or [])}

    try:
        meta = load_restaurant_metadata()
    except Exception as e:
        logger.warning(f"Không thể nạp restaurant metadata cho smart retrieval: {e}")
        return []

    scored_results = []
    for r in meta.values():
        rid = str(r.get("restaurant_id"))
        name = str(r.get("name", "")).strip()
        if rid in existing_ids or rid in current_ids or name.lower() in current_names:
            continue

        cat = str(r.get("category", "") or "")
        distr = str(r.get("district", "") or "")
        search_text = f"{name} {cat} {distr}".lower()

        match_score = 0.0
        # Food term matching
        for f in matched_food:
            if f in name.lower():
                match_score += 150.0
            elif f in cat.lower():
                match_score += 100.0
            elif f in search_text:
                match_score += 50.0

        # Vibe matching
        for v in matched_vibes:
            if v in name.lower():
                match_score += 80.0
            elif v in cat.lower():
                match_score += 50.0
            elif v in search_text:
                match_score += 30.0

        # Cafe category matching
        if any(c in q for c in ["cafe", "cà phê", "coffee"]) and any(
            c in cat.lower() for c in ["café", "cafe", "cà phê", "coffee", "dessert"]
        ):
            match_score += 50.0

        # Romantic / quiet matching
        if any(v in q for v in ["lãng mạn", "yên tĩnh", "ấm cúng"]):
            if r.get("couple_score", 0) >= 0.8:
                match_score += 40.0
            if r.get("date_score", 0) >= 0.8:
                match_score += 30.0

        if match_score <= 0.0:
            continue

        lat = r.get("latitude")
        lon = r.get("longitude")
        min_dist_km = 999.0
        progress = 0.5
        if lat and lon:
            d_orig = haversine_distance_km(origin_lat, origin_lon, lat, lon) or 999.0
            d_dest = haversine_distance_km(dest_lat, dest_lon, lat, lon) or 999.0
            min_dist_km = min(d_orig, d_dest)
            if current_stops:
                for s in current_stops:
                    if s.latitude and s.longitude:
                        d_s = haversine_distance_km(s.latitude, s.longitude, lat, lon) or 999.0
                        if d_s < min_dist_km:
                            min_dist_km = d_s
            if (d_orig + d_dest) > 0:
                progress = max(0.0, min(1.0, d_orig / (d_orig + d_dest)))

        rating = r.get("community_stars") or 4.0
        revs = r.get("review_count", 0)
        quality = (rating / 5.0) * 10.0 + min(5.0, revs / 10.0)

        # Penalize distant places (> 15km)
        dist_penalty = min(30.0, min_dist_km * 2.0)
        total_score = match_score - dist_penalty + quality

        scored_results.append({
            "score": total_score,
            "match_score": match_score,
            "dist_km": min_dist_km,
            "progress": progress,
            "data": r,
        })

    scored_results.sort(key=lambda x: x["score"], reverse=True)
    top_candidates: List[RefinementCandidatePoi] = []
    for item in scored_results[:limit]:
        r = item["data"]
        lat = r.get("latitude") or origin_lat or 10.77
        lon = r.get("longitude") or origin_lon or 106.69
        top_candidates.append(
            RefinementCandidatePoi(
                poi_id=str(r.get("restaurant_id")),
                name=str(r.get("name")),
                category=str(r.get("category") or "Quán ăn"),
                latitude=float(lat),
                longitude=float(lon),
                rating=float(r.get("community_stars") or 4.5),
                review_count=int(r.get("review_count") or 10),
                price_min=float(r["price_min"]) if r.get("price_min") is not None else None,
                price_max=float(r["price_max"]) if r.get("price_max") is not None else None,
                route_proximity_meters=round(item["dist_km"] * 1000.0, 1),
                route_progress=round(item["progress"], 2),
                opening_hours=r.get("opening_hours"),
            )
        )
    return top_candidates


# ================= Gemini LLM Caller =================

def sanitize_log_message(msg: str) -> str:
    """Loại bỏ API key khỏi chuỗi log hoặc thông báo lỗi."""
    msg = re.sub(r'([?&]key=)[^&\s]+', r'\1[REDACTED]', msg)
    msg = re.sub(r'(x-goog-api-key["\']?\s*:\s*["\'])[^"\']+', r'\1[REDACTED]', msg)
    return msg


def resolve_gemini_api_key() -> str:
    """Ưu tiên 1: GEMINI_API_KEY, Ưu tiên 2: LLM_API_KEY, fallback cấu hình."""
    key = os.getenv("GEMINI_API_KEY") or os.getenv("LLM_API_KEY") or ""
    if not key:
        key = getattr(cfg, "LLM_API_KEY", "") or getattr(cfg, "GEMINI_API_KEY", "")
    return key.strip()


def resolve_gemini_model() -> str:
    """Mặc định gemini-3.8-flash, cho phép ghi đè qua LLM_MODEL hoặc GEMINI_MODEL."""
    model = os.getenv("LLM_MODEL") or os.getenv("GEMINI_MODEL") or ""
    if not model:
        model = getattr(cfg, "LLM_MODEL", "gemini-3.8-flash")
    return model.strip()


class GeminiLLMClient:
    def __init__(
        self,
        api_key: Optional[str] = None,
        model: Optional[str] = None,
        timeout_seconds: Optional[float] = None,
    ):
        self.api_key = api_key if api_key is not None else resolve_gemini_api_key()
        self.primary_model = model if model is not None else resolve_gemini_model()
        self.timeout_seconds = timeout_seconds or getattr(cfg, "LLM_TIMEOUT_SECONDS", 25.0)
        self.base_url = "https://generativelanguage.googleapis.com/v1beta/models"
        self.last_error_code: Optional[str] = None
        self.last_error_message: Optional[str] = None

    def is_available(self) -> bool:
        return bool(self.api_key and self.api_key.strip())

    def call_generate_content(self, system_instruction: str, prompt: str) -> Optional[str]:
        if not self.is_available():
            self.last_error_code = "KEY_MISSING"
            self.last_error_message = "GEMINI_API_KEY chưa được cấu hình."
            return None

        self.last_error_code = None
        self.last_error_message = None

        url = f"{self.base_url}/{self.primary_model}:generateContent"
        headers = {
            "Content-Type": "application/json",
            "x-goog-api-key": self.api_key,
        }
        payload = {
            "contents": [
                {
                    "parts": [
                        {"text": f"{system_instruction}\n\n---\n{prompt}"}
                    ]
                }
            ],
            "generationConfig": {
                "temperature": 0.2,
                "responseMimeType": "application/json",
            },
        }

        max_attempts = 2  # Chỉ retry cho lỗi tạm thời 429 hoặc 503
        for attempt in range(max_attempts):
            try:
                logger.info(f"Calling Gemini ({self.primary_model}) attempt={attempt+1} for itinerary refinement...")
                with httpx.Client(timeout=self.timeout_seconds) as client:
                    resp = client.post(url, headers=headers, json=payload)

                if resp.status_code == 200:
                    data = resp.json()
                    candidates = data.get("candidates", [])
                    if candidates:
                        parts = candidates[0].get("content", {}).get("parts", [])
                        if parts:
                            return parts[0].get("text", "")
                    self.last_error_code = "EMPTY_RESPONSE"
                    self.last_error_message = "Gemini API trả về nội dung rỗng."
                    return None

                # Xử lý các mã lỗi cụ thể (chống lộ API key)
                if resp.status_code in (401, 403):
                    self.last_error_code = "AUTHENTICATION_FAILED"
                    self.last_error_message = f"Xác thực Gemini API thất bại ({resp.status_code})."
                    logger.warning("Gemini API authentication failed (401/403). Permanent error, no retry.")
                    return None

                if resp.status_code == 404:
                    self.last_error_code = "MODEL_NOT_FOUND"
                    self.last_error_message = f"Model '{self.primary_model}' không tồn tại trên Gemini API (404)."
                    logger.warning(f"Gemini model '{self.primary_model}' not found (404). Permanent error, no retry.")
                    return None

                if resp.status_code == 400:
                    self.last_error_code = "BAD_REQUEST"
                    self.last_error_message = "Yêu cầu đến Gemini API không hợp lệ (400)."
                    logger.warning("Gemini API returned 400 Bad Request. Permanent error, no retry.")
                    return None

                if resp.status_code == 429:
                    self.last_error_code = "RATE_LIMIT_EXCEEDED"
                    self.last_error_message = "Vượt quá giới hạn yêu cầu của Gemini API (429 Rate Limit)."
                    logger.warning(f"Gemini API 429 Rate Limit (attempt {attempt+1}).")
                    if attempt + 1 < max_attempts:
                        time.sleep(1.0)
                        continue
                    return None

                if resp.status_code in (500, 502, 503, 504):
                    self.last_error_code = "SERVICE_UNAVAILABLE"
                    self.last_error_message = f"Gemini API tạm thời không khả dụng ({resp.status_code})."
                    logger.warning(f"Gemini API server status {resp.status_code} (attempt {attempt+1}).")
                    if attempt + 1 < max_attempts:
                        time.sleep(1.0)
                        continue
                    return None

                # Các mã lỗi HTTP khác
                self.last_error_code = f"HTTP_{resp.status_code}"
                self.last_error_message = f"Gemini API trả về mã lỗi HTTP {resp.status_code}."
                logger.warning(f"Gemini API returned status {resp.status_code}.")
                return None

            except httpx.TimeoutException:
                self.last_error_code = "REQUEST_TIMEOUT"
                self.last_error_message = f"Kết nối đến Gemini API quá thời gian ({self.timeout_seconds}s)."
                logger.warning(f"Gemini API request timed out ({self.timeout_seconds}s).")
                return None

            except httpx.RequestError as e:
                self.last_error_code = "NETWORK_ERROR"
                self.last_error_message = "Lỗi kết nối mạng đến Gemini API."
                logger.warning(sanitize_log_message(f"Network error calling Gemini: {type(e).__name__}"))
                return None

            except Exception as e:
                self.last_error_code = "UNKNOWN_ERROR"
                self.last_error_message = "Lỗi không xác định khi gọi Gemini API."
                logger.warning(sanitize_log_message(f"Unexpected error calling Gemini: {type(e).__name__}"))
                return None

        return None



# ================= Grounding & Validation Guard =================

def validate_and_ground_recommendations(
    raw_recommendations: List[Dict[str, Any]],
    current_stops: List[RefinementStopItem],
    candidate_pois: List[RefinementCandidatePoi],
) -> List[RefinementRecommendation]:
    """Đảm bảo mọi đề xuất đều được liên kết thực tế với dữ liệu:
    - replacement_poi_id PHẢI tồn tại trong danh sách candidate_pois được cung cấp (chống bịa đặt địa điểm).
    - target_stop_id PHẢI tồn tại trong danh sách current_stops hiện tại.
    - Thời gian đề xuất hợp lý (15 - 240 phút).
    - requires_user_approval luôn bằng True (người dùng giữ toàn quyền quyết định).
    """
    valid_current_stop_ids: Dict[str, str] = {s.stop_id: s.name for s in current_stops}
    valid_candidate_ids: Dict[str, str] = {c.poi_id: c.name for c in candidate_pois}
    valid_candidate_by_name: Dict[str, RefinementCandidatePoi] = {
        c.name.strip().lower(): c for c in candidate_pois if c.name
    }

    grounded: List[RefinementRecommendation] = []
    rec_counter = 1

    for rec in raw_recommendations:
        if not isinstance(rec, dict):
            continue
        rec_type = rec.get("type")
        if rec_type not in ["add_stop", "remove_stop", "replace_stop", "adjust_duration", "reorder_stops", "general_advice"]:
            continue

        target_id = rec.get("target_stop_id")
        target_name = rec.get("target_stop_name")
        rep_id = rec.get("replacement_poi_id")
        rep_name = rec.get("replacement_poi_name")
        duration = rec.get("proposed_duration_minutes")

        # 1. replace_stop validation: chống ảo giác POI
        if rec_type in ["add_stop", "replace_stop"]:
            # Target stop phải có thực trong hành trình
            if rec_type == "replace_stop" and (not target_id or target_id not in valid_current_stop_ids):
                continue
            if rec_type == "replace_stop":
                target_name = valid_current_stop_ids[target_id]

            # Replacement POI phải có thực trong candidates và chưa có trong current_stops
            if rep_id and rep_id in valid_candidate_ids:
                if rep_id in valid_current_stop_ids:
                    # Đã có trong lịch trình rồi, không thay thế bằng chính nó
                    continue
                rep_name = valid_candidate_ids[rep_id]
            elif rep_name and rep_name.strip().lower() in valid_candidate_by_name:
                cand = valid_candidate_by_name[rep_name.strip().lower()]
                if cand.poi_id in valid_current_stop_ids:
                    continue
                rep_id = cand.poi_id
                rep_name = cand.name
            else:
                # Bịa đặt POI hoặc POI không nằm trong danh sách hành lang -> loại bỏ ngay lập tức
                logger.warning(f"Discarding fabricated replacement POI: id={rep_id}, name={rep_name}")
                continue

        # 2. remove_stop & adjust_duration: target_stop phải có thực
        elif rec_type in ["remove_stop", "adjust_duration"]:
            if not target_id or target_id not in valid_current_stop_ids:
                continue
            target_name = valid_current_stop_ids[target_id]

            if rec_type == "adjust_duration":
                if duration is not None:
                    duration = max(15, min(240, int(duration)))
                else:
                    duration = 45

        reason = str(rec.get("reason") or "Tối ưu trải nghiệm cho cặp đôi").strip()
        benefit = str(rec.get("benefit") or "Phù hợp hơn với lịch trình mong muốn").strip()
        trade_off = rec.get("trade_off")
        if trade_off:
            trade_off = str(trade_off).strip()

        grounded.append(
            RefinementRecommendation(
                id=f"rec-{rec_counter}",
                type=rec_type,
                target_stop_id=target_id,
                target_stop_name=target_name,
                replacement_poi_id=rep_id,
                replacement_poi_name=rep_name,
                proposed_duration_minutes=duration,
                reason=reason,
                benefit=benefit,
                trade_off=trade_off,
                requires_user_approval=True,
            )
        )
        rec_counter += 1

    return grounded


# ================= Deterministic Rule-Based Refiner =================

def refine_itinerary_rule_based(
    request: ItineraryRefineRequest,
    intent: RefinementIntentAnalysis,
) -> ItineraryRefineResponse:
    """Tự động phân tích và sinh đề xuất dựa trên quy tắc nghiệp vụ khi LLM không khả dụng."""
    stops = request.current_stops
    candidates = request.candidate_pois
    time_summary = request.timeline_summary
    budget_summary = request.budget_summary

    issues: List[str] = []
    recommendations_raw: List[Dict[str, Any]] = []

    # 1. Đánh giá tính khả thi thời gian
    time_feasibility = "feasible"
    if time_summary and time_summary.available_duration_minutes:
        available = time_summary.available_duration_minutes
        total = time_summary.total_duration_minutes
        if total > available:
            time_feasibility = "infeasible"
            excess = total - available
            issues.append(f"Tổng thời gian ({total} phút) vượt quá quỹ thời gian dự kiến {excess} phút.")
        elif total > available * 0.9:
            time_feasibility = "tight"
            issues.append("Thời gian lịch trình khá sát với quỹ thời gian dự kiến.")

    # 2. Đánh giá tính khả thi ngân sách
    effective_budget_vnd = intent.max_budget_vnd or (
        budget_summary.configured_budget_vnd if budget_summary else None
    )
    budget_feasibility = "within_budget"
    if budget_summary and effective_budget_vnd:
        total_cost = budget_summary.total_estimated_cost_vnd
        if total_cost > effective_budget_vnd:
            budget_feasibility = "over_budget"
            excess_budget = total_cost - effective_budget_vnd
            issues.append(
                f"Tổng chi phí ước tính ({total_cost:,.0f}đ) vượt quá ngân sách {effective_budget_vnd:,.0f}đ khoảng {excess_budget:,.0f}đ."
            )

    # 3. Đánh giá nhịp độ (pace)
    if len(stops) <= 1:
        itinerary_pace = "relaxed"
    elif len(stops) >= 3 or (time_summary and time_summary.total_duration_minutes > 240):
        itinerary_pace = "busy"
    else:
        itinerary_pace = "balanced"

    # 4. Sinh các đề xuất có căn cứ thực tế
    selected_stop_ids = {s.stop_id for s in stops}
    available_candidates = [c for c in candidates if c.poi_id not in selected_stop_ids]

    q_lower = request.user_query.lower()

    # Detect specific food/dish keywords
    food_terms = [
        "bánh canh cua", "bánh canh", "sushi", "sashimi", "bún bò", "phở", "cơm tấm",
        "lẩu", "nướng", "bbq", "hải sản", "ốc", "pizza", "pasta", "mì ý", "dimsum",
        "bánh xèo", "bún đậu", "hủ tiếu", "bò né", "steak", "gà rán", "trà sữa", "cafe",
        "cà phê", "coffee", "bánh ngọt", "dessert", "kem", "chè", "bar", "cocktail", "pub",
    ]
    requested_foods = [f for f in food_terms if f in q_lower]

    # Handle explicit request to add/change a dish or experience
    add_intent_keywords = ["thêm", "them", "add", "ăn", "uống", "muốn", "tìm", "đổi", "ghé", "quán"]
    has_add_intent = any(keyword in q_lower for keyword in add_intent_keywords)

    if has_add_intent:
        if requested_foods:
            target_dish = requested_foods[0]
            # Match candidates against the requested dish
            matching_candidates = [
                c for c in available_candidates
                if target_dish in f"{c.name} {c.category or ''}".lower()
            ]
            if matching_candidates:
                candidate_to_add = max(
                    matching_candidates,
                    key=lambda c: (c.rating or 0.0, -(c.route_proximity_meters or 999999.0))
                )
                recommendations_raw.append({
                    "type": "add_stop",
                    "replacement_poi_id": candidate_to_add.poi_id,
                    "replacement_poi_name": candidate_to_add.name,
                    "reason": f"'{candidate_to_add.name}' là địa điểm phù hợp với món '{target_dish}' dọc lộ trình của bạn.",
                    "benefit": f"Bổ sung trải nghiệm {target_dish} từ dữ liệu ẩm thực đã xác minh gần lộ trình.",
                    "trade_off": "Thời gian và chi phí dự kiến của lịch trình sẽ tăng thêm."
                })
            else:
                # Honest notification when no candidate matches the requested dish
                recommendations_raw.append({
                    "type": "general_advice",
                    "reason": f"Hệ thống đã rà soát cơ sở dữ liệu dọc tuyến đường nhưng không tìm thấy quán '{target_dish}' phù hợp gần lộ trình.",
                    "benefit": "Bạn có thể mở rộng bán kính di chuyển sang các khu vực lân cận hoặc chọn món ẩm thực khác.",
                    "trade_off": None
                })
        elif any(c in q_lower for c in ["cafe", "cà phê", "coffee", "trà sữa"]):
            # Match cafe candidates
            matching_cafes = [
                c for c in available_candidates
                if any(k in f"{c.name} {c.category or ''}".lower() for k in ["cafe", "cà phê", "coffee", "dessert"])
            ]
            if matching_cafes:
                best_cafe = max(matching_cafes, key=lambda c: (c.rating or 0.0, -(c.route_proximity_meters or 999999.0)))
                recommendations_raw.append({
                    "type": "add_stop",
                    "replacement_poi_id": best_cafe.poi_id,
                    "replacement_poi_name": best_cafe.name,
                    "reason": f"'{best_cafe.name}' là quán cafe/dessert có đánh giá cao dọc theo tuyến đường.",
                    "benefit": "Không gian thư giãn phù hợp cho cặp đôi nghỉ ngơi và trò chuyện.",
                    "trade_off": "Tăng thêm khoảng 45 phút thời gian dừng chân."
                })
            else:
                recommendations_raw.append({
                    "type": "general_advice",
                    "reason": "Không tìm thấy quán cafe bổ sung khả dụng dọc hành lang di chuyển hiện tại.",
                    "benefit": "Bạn có thể điều chỉnh lộ trình hoặc kéo dài thời gian tại điểm dừng hiện có.",
                    "trade_off": None
                })
        elif any(w in q_lower for w in ["thêm điểm", "thêm địa điểm", "thêm quán"]):
            if available_candidates:
                best_cand = max(available_candidates, key=lambda c: (c.rating or 0.0, -(c.route_proximity_meters or 999999.0)))
                recommendations_raw.append({
                    "type": "add_stop",
                    "replacement_poi_id": best_cand.poi_id,
                    "replacement_poi_name": best_cand.name,
                    "reason": f"'{best_cand.name}' có đánh giá xuất sắc ({best_cand.rating or 4.5} sao) dọc theo lộ trình.",
                    "benefit": "Bổ sung điểm dừng chân chất lượng cao đã xác minh mà không đi quá xa.",
                    "trade_off": "Thời gian và chi phí dự kiến sẽ tăng."
                })

    # Đề xuất A: Giảm bớt điểm dừng nếu quá giờ hoặc người dùng yêu cầu "giảm bớt" / "hơi dày"
    wants_fewer_stops = intent.pace == "relaxed" or any(
        w in request.user_query.lower() for w in ["giảm bớt", "bớt điểm", "hơi dày", "quá tải", "ít điểm"]
    )
    if (time_feasibility == "infeasible" or wants_fewer_stops) and len(stops) >= 2:
        # Chọn điểm có thời gian ghé thăm dài nhất hoặc chi phí cao nhất
        stop_to_remove = max(stops, key=lambda s: (s.visit_duration_minutes, s.estimated_cost_vnd or 0))
        recommendations_raw.append({
            "type": "remove_stop",
            "target_stop_id": stop_to_remove.stop_id,
            "target_stop_name": stop_to_remove.name,
            "reason": f"'{stop_to_remove.name}' chiếm {stop_to_remove.visit_duration_minutes} phút và khiến lịch trình bị dày.",
            "benefit": f"Tiết kiệm {stop_to_remove.visit_duration_minutes} phút, giúp buổi hẹn thong thả và thư thái hơn.",
            "trade_off": f"Bỏ qua trải nghiệm tại {stop_to_remove.name}.",
        })

    # Đề xuất B: Rút ngắn thời gian ghé thăm nếu thời gian sát
    if time_feasibility in ["tight", "infeasible"] and stops:
        long_stops = [s for s in stops if s.visit_duration_minutes >= 60]
        if long_stops:
            target = long_stops[0]
            new_dur = max(30, target.visit_duration_minutes - 30)
            recommendations_raw.append({
                "type": "adjust_duration",
                "target_stop_id": target.stop_id,
                "target_stop_name": target.name,
                "proposed_duration_minutes": new_dur,
                "reason": f"Thời gian dừng chân tại '{target.name}' đang là {target.visit_duration_minutes} phút.",
                "benefit": f"Tiết kiệm {target.visit_duration_minutes - new_dur} phút mà vẫn trải nghiệm được quán.",
                "trade_off": "Thời gian thưởng thức và trò chuyện sẽ nhanh gọn hơn.",
            })

    # Đề xuất C: Thay thế điểm dừng nếu người dùng muốn thể loại cụ thể (VD: cafe / ngắm cảnh) hoặc tiết kiệm
    for req_cat in intent.requested_categories:
        has_category = any(req_cat.lower() in s.category.lower() or req_cat.lower() in s.name.lower() for s in stops)
        if not has_category and available_candidates and stops:
            # Tìm candidate phù hợp trong danh sách có sẵn
            matching_cands = [
                c for c in available_candidates
                if req_cat.lower() in (c.category or "").lower() or req_cat.lower() in c.name.lower()
            ]
            if matching_cands:
                rep_cand = max(matching_cands, key=lambda c: c.rating or 0.0)
                # Thay cho một stop có rating thấp hơn hoặc xa hơn
                target_stop = min(stops, key=lambda s: s.order_index)
                recommendations_raw.append({
                    "type": "replace_stop",
                    "target_stop_id": target_stop.stop_id,
                    "target_stop_name": target_stop.name,
                    "replacement_poi_id": rep_cand.poi_id,
                    "replacement_poi_name": rep_cand.name,
                    "reason": f"Bạn mong muốn trải nghiệm '{req_cat}' nhưng lịch trình hiện chưa có.",
                    "benefit": f"Bổ sung '{rep_cand.name}' chuẩn phong cách {req_cat} dọc theo lộ trình.",
                    "trade_off": f"Thay thế điểm đến '{target_stop.name}'.",
                })
                break

    # Đề xuất D: Sắp xếp lại thứ tự nếu có từ 2 điểm trở lên và người dùng nhắc đến sắp xếp / tối ưu
    if len(stops) >= 2 and any(w in request.user_query.lower() for w in ["sắp xếp", "thứ tự", "hợp lý", "đường đi", "vòng vèo", "reorder", "optimize"]):
        recommendations_raw.append({
            "type": "reorder_stops",
            "reason": "Tối ưu hóa thứ tự ghé thăm theo tiến trình đường đi bộ/xe thực tế từ A đến B.",
            "benefit": "Hạn chế tối đa việc đi vòng, tiết kiệm thời gian di chuyển giữa các chặng.",
            "trade_off": None,
        })

    # Đề xuất E: Lời khuyên chung
    if not recommendations_raw or len(stops) >= 1:
        recommendations_raw.append({
            "type": "general_advice",
            "reason": "Tối ưu hóa trải nghiệm thực tế cho cặp đôi tại TP. Hồ Chí Minh.",
            "benefit": "Nên đặt bàn trước vào khung giờ cao điểm (19:00 - 20:30) để giữ vị trí đẹp và có chỗ gửi xe thuận tiện.",
            "trade_off": None,
        })

    grounded_recs = validate_and_ground_recommendations(recommendations_raw, stops, candidates)

    summary_msg = f"Lịch trình hiện có {len(stops)} điểm dừng với nhịp độ '{itinerary_pace}'."
    if issues:
        summary_msg += " " + " ".join(issues)
    else:
        summary_msg += " Lịch trình phù hợp và cân đối với thời gian và lộ trình di chuyển."

    return ItineraryRefineResponse(
        status="success",
        message="Phân tích lịch trình thành công (Rule-Based Fallback Engine).",
        provider="rule_based_fallback",
        intent_analysis=intent,
        itinerary_assessment=RefinementAssessment(
            summary=summary_msg,
            pace=itinerary_pace,
            time_feasibility=time_feasibility,
            budget_feasibility=budget_feasibility,
            issues=issues,
        ),
        recommendations=grounded_recs,
    )


# ================= Master Service Class =================

class ItineraryRefinementService:
    def __init__(self):
        self.llm_client = GroqItineraryProvider()

    def refine_itinerary(self, request: ItineraryRefineRequest) -> ItineraryRefineResponse:
        """Thực hiện tinh chỉnh lịch trình bằng LLM thực tế hoặc Fallback Engine."""
        # 1. Trích xuất ý định cơ sở
        heuristic_intent = extract_intent_heuristics(request.user_query)

        # Smart Candidate Retrieval: Bổ sung 3-5 candidates thực tế từ 853 quán sạch khớp ý định người dùng
        supplemental_candidates = retrieve_intent_matching_candidates(
            query=request.user_query,
            origin_lat=request.origin.latitude,
            origin_lon=request.origin.longitude,
            dest_lat=request.destination.latitude,
            dest_lon=request.destination.longitude,
            current_stops=request.current_stops,
            existing_candidates=request.candidate_pois,
            limit=5,
        )
        if supplemental_candidates:
            existing_ids = {c.poi_id for c in request.candidate_pois}
            new_cands = [sc for sc in supplemental_candidates if sc.poi_id not in existing_ids]
            request.candidate_pois = new_cands + request.candidate_pois

        # 2. Nếu Groq khả dụng, tạo structured refinement response
        if cfg.AI_PROVIDER == "groq" and self.llm_client.is_available():
            system_prompt = """Bạn là Chuyên gia Lập kế hoạch Hẹn hò và Tối ưu Lịch trình của CoupleLife AI tại TP. Hồ Chí Minh.
Nhiệm vụ: Phân tích mong muốn tự nhiên của người dùng, đánh giá lịch trình hiện tại và đưa ra các đề xuất điều chỉnh cụ thể.

QUY TẮC CỐT LÕI (TUYỆT ĐỐI TUÂN THỦ - CHỐNG BỊA ĐẶT DỮ LIỆU):
1. KHÔNG ĐƯỢC BỊA ĐẶT địa điểm, tên quán, tọa độ, hay ID.
2. Mọi đề xuất 'add_stop' hoặc 'replace_stop' thì `replacement_poi_id` và `replacement_poi_name` BẮT BUỘC phải lấy từ danh sách [CANDIDATE_POIS] được cung cấp và KHÔNG được trùng với điểm đã chọn.
3. Mọi đề xuất 'remove_stop' hoặc 'adjust_duration' thì `target_stop_id` và `target_stop_name` BẮT BUỘC phải lấy từ danh sách [CURRENT_STOPS].
4. Đề xuất mang tính chất GỢI Ý ĐỂ NGƯỜI DÙNG DUYỆT (requires_user_approval: true). Không tự ý thay đổi dữ liệu ngầm.
5. Nếu người dùng yêu cầu thêm món ăn/địa điểm cụ thể (ví dụ bánh canh, sushi, cafe...), hãy chọn đúng địa điểm trong [CANDIDATE_POIS] có tên hoặc loại hình khớp với yêu cầu đó. Tuyệt đối không chọn địa điểm không liên quan.
6. Nếu trong [CANDIDATE_POIS] không có địa điểm nào phù hợp với món yêu cầu, hãy dùng type 'general_advice' để thông báo thành thật rằng không tìm thấy quán phù hợp dọc lộ trình, không được tự ý gán quán sai món.
7. Định dạng trả về PHẢI là một JSON duy nhất theo cấu trúc:
{
  "intent_analysis": {
    "vibe": ["nhẹ nhàng", "lãng mạn"],
    "pace": "relaxed" | "balanced" | "fast",
    "max_budget_vnd": 500000 hoặc null,
    "max_duration_minutes": 180 hoặc null,
    "requested_categories": ["cafe", "ngắm cảnh"],
    "special_preferences": ["không đi quá xa"]
  },
  "itinerary_assessment": {
    "summary": "Tóm tắt đánh giá lịch trình bằng tiếng Việt thân thiện, súc tích (2-3 câu)...",
    "pace": "relaxed" | "balanced" | "busy",
    "time_feasibility": "feasible" | "tight" | "infeasible" | "unknown",
    "budget_feasibility": "within_budget" | "over_budget" | "unknown",
    "issues": ["Danh sách các điểm chưa ổn nếu có"]
  },
  "recommendations": [
    {
      "type": "add_stop" | "remove_stop" | "replace_stop" | "adjust_duration" | "reorder_stops" | "general_advice",
      "target_stop_id": "ID từ CURRENT_STOPS nếu có",
      "target_stop_name": "Tên điểm bị tác động",
      "replacement_poi_id": "ID từ CANDIDATE_POIS nếu type là add_stop hoặc replace_stop",
      "replacement_poi_name": "Tên điểm thay thế từ CANDIDATE_POIS",
      "proposed_duration_minutes": số phút ghé quán nếu type là adjust_duration,
      "reason": "Lý do vì sao đề xuất thay đổi này",
      "benefit": "Lợi ích mang lại (VD: tiết kiệm 45 phút, đúng món ăn mong muốn)",
      "trade_off": "Điểm phải đánh đổi nếu có (VD: thời gian và chi phí tăng)",
      "requires_user_approval": true
    }
  ]
}
"""
            user_context = {
                "user_query": request.user_query,
                "origin": {"name": request.origin.name, "lat": request.origin.latitude, "lon": request.origin.longitude},
                "destination": {"name": request.destination.name, "lat": request.destination.latitude, "lon": request.destination.longitude},
                "CURRENT_STOPS": [
                    {
                        "stop_id": s.stop_id,
                        "name": s.name,
                        "category": s.category,
                        "visit_duration_minutes": s.visit_duration_minutes,
                        "estimated_cost_vnd": s.estimated_cost_vnd,
                        "price_status": s.price_status,
                        "opening_hours_status": s.opening_hours_status,
                        "order_index": s.order_index,
                    }
                    for s in request.current_stops
                ],
                "CANDIDATE_POIS": [
                    {
                        "poi_id": c.poi_id,
                        "name": c.name,
                        "category": c.category,
                        "rating": c.rating,
                        "review_count": c.review_count,
                        "price_min": c.price_min,
                        "price_max": c.price_max,
                        "route_progress": c.route_progress,
                    }
                    for c in request.candidate_pois[:20]  # Giới hạn top 20 candidate tránh tràn context
                ],
                "route_summary": request.route_summary.model_dump() if request.route_summary else None,
                "timeline_summary": request.timeline_summary.model_dump() if request.timeline_summary else None,
                "budget_summary": request.budget_summary.model_dump() if request.budget_summary else None,
                "trip_context": request.trip_context.model_dump() if request.trip_context else None,
            }

            prompt_text = f"Dữ liệu chuyến đi và yêu cầu của người dùng:\n{json.dumps(user_context, ensure_ascii=False, indent=2)}"

            raw_response = self.llm_client.call_generate_content(system_prompt, prompt_text)
            if raw_response:
                try:
                    cleaned = raw_response.strip()
                    if cleaned.startswith("```json"):
                        cleaned = cleaned[7:]
                    if cleaned.startswith("```"):
                        cleaned = cleaned[3:]
                    if cleaned.endswith("```"):
                        cleaned = cleaned[:-3]
                    parsed = json.loads(cleaned.strip())

                    intent_data = parsed.get("intent_analysis", {})
                    final_intent = RefinementIntentAnalysis(
                        vibe=intent_data.get("vibe") or heuristic_intent.vibe,
                        pace=intent_data.get("pace") or heuristic_intent.pace,
                        max_budget_vnd=intent_data.get("max_budget_vnd") or heuristic_intent.max_budget_vnd,
                        max_duration_minutes=intent_data.get("max_duration_minutes") or heuristic_intent.max_duration_minutes,
                        requested_categories=intent_data.get("requested_categories") or heuristic_intent.requested_categories,
                        special_preferences=intent_data.get("special_preferences") or heuristic_intent.special_preferences,
                    )

                    assessment_data = parsed.get("itinerary_assessment", {})
                    final_assessment = RefinementAssessment(
                        summary=str(assessment_data.get("summary") or "Đã phân tích lịch trình với Groq."),
                        pace=assessment_data.get("pace", "balanced"),
                        time_feasibility=assessment_data.get("time_feasibility", "feasible"),
                        budget_feasibility=assessment_data.get("budget_feasibility", "within_budget"),
                        issues=assessment_data.get("issues", []),
                    )

                    raw_recs = parsed.get("recommendations", [])
                    grounded_recs = validate_and_ground_recommendations(
                        raw_recs,
                        request.current_stops,
                        request.candidate_pois,
                    )

                    return ItineraryRefineResponse(
                        status="success",
                        message="Lịch trình đã được phân tích và tinh chỉnh bởi Groq.",
                         provider=f"groq ({self.llm_client.primary_model})",
                        intent_analysis=final_intent,
                        itinerary_assessment=final_assessment,
                        recommendations=grounded_recs,
                    )
                except Exception as parse_err:
                    logger.warning(f"Error parsing Groq response: {parse_err}. Falling back to rule-based engine.")

        # 3. Fallback Deterministic Refinement Engine
        if not getattr(cfg, "AI_FALLBACK_ENABLED", True):
            return ItineraryRefineResponse(
                status="unavailable",
                message="AI itinerary refinement is unavailable and deterministic fallback is disabled.",
                provider="groq",
                intent_analysis=heuristic_intent,
                itinerary_assessment=RefinementAssessment(
                    summary="Không thể phân tích lịch trình vì dịch vụ AI hiện không khả dụng.",
                    pace="unknown",
                    time_feasibility="unknown",
                    budget_feasibility="unknown",
                    issues=["Groq provider unavailable."],
                ),
                recommendations=[],
            )

        fallback = refine_itinerary_rule_based(request, heuristic_intent)
        if self.llm_client.is_available():
            err_msg = self.llm_client.last_error_message or "Groq API phản hồi không hợp lệ"
            fallback.message = f"Phân tích hoàn tất bởi Rule-Based Fallback Engine (Groq {self.llm_client.primary_model}: {err_msg})."
        else:
            fallback.message = "Phân tích hoàn tất bởi Rule-Based Fallback Engine (GROQ_API_KEY chưa cấu hình)."
        return fallback


itinerary_refinement_service = ItineraryRefinementService()

