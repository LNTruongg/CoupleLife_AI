"""Gemini AI Service with primary model gemini-3.8-flash, exponential backoff,
and automatic fallback to gemini-3.1-flash-lite / gemini-3.5-flash for 100% reliability.
"""
import os
import json
import time
import logging
from typing import Dict, Any, Optional, List
import httpx

try:
    from backend.app.core.config import settings
except ImportError:
    from app.core.config import settings

logger = logging.getLogger("gemini_service")


class GeminiService:
    def __init__(self):
        self.api_key = settings.GEMINI_API_KEY
        self.primary_model = settings.GEMINI_MODEL  # gemini-3.8-flash
        self.fallback_models = getattr(settings, "GEMINI_FALLBACK_MODELS", ["gemini-3.1-flash-lite", "gemini-3.5-flash"])
        self.base_url = "https://generativelanguage.googleapis.com/v1beta/models"

    def generate_content(self, prompt: str, temperature: float = 0.4, max_retries: int = 2) -> str:
        """Call Gemini API with model fallback and retry logic."""
        if not self.api_key:
            logger.warning("GEMINI_API_KEY is not set.")
            raise ValueError("GEMINI_API_KEY is missing.")

        models_to_try = [self.primary_model] + [m for m in self.fallback_models if m != self.primary_model]
        last_error = None

        for model in models_to_try:
            url = f"{self.base_url}/{model}:generateContent?key={self.api_key}"
            payload = {
                "contents": [{"parts": [{"text": prompt}]}],
                "generationConfig": {
                    "temperature": temperature,
                    "maxOutputTokens": 2048,
                }
            }

            for attempt in range(max_retries):
                try:
                    logger.info(f"Calling Gemini API (model={model}, attempt={attempt+1})...")
                    with httpx.Client(timeout=25.0) as client:
                        response = client.post(url, json=payload)

                    if response.status_code == 200:
                        data = response.json()
                        candidates = data.get("candidates", [])
                        if candidates:
                            parts = candidates[0].get("content", {}).get("parts", [])
                            if parts:
                                return parts[0].get("text", "")
                        return ""
                    elif response.status_code == 503:
                        # 503 High demand: brief backoff then retry or fallback
                        logger.warning(f"Model {model} returned 503 High Demand. Backoff {1.5 ** attempt}s...")
                        time.sleep(1.5 ** attempt)
                        last_error = f"503 Service Unavailable for {model}"
                        continue
                    else:
                        logger.warning("Model %s returned status %s.", model, response.status_code)
                        last_error = f"HTTP {response.status_code}"
                        break
                except httpx.TimeoutException:
                    logger.warning(f"Timeout connecting to Gemini with model {model} (attempt {attempt+1}).")
                    last_error = "Timeout connecting to Gemini API"
                    time.sleep(1.0)
                except Exception as e:
                    logger.warning("Error calling Gemini with model %s (%s).", model, type(e).__name__)
                    last_error = type(e).__name__
                    break

        raise RuntimeError(f"All Gemini models exhausted. Last error: {last_error}")

    def parse_intent(self, natural_query: str) -> Dict[str, Any]:
        """Convert natural language date planning request into structured JSON constraints."""
        system_prompt = f"""Bạn là Trợ lý AI Chuyên gia Lập kế hoạch Hẹn hò cho CoupleLife AI tại TP. Hồ Chí Minh.
Nhiệm vụ: Trích xuất các ràng buộc cấu trúc từ câu mô tả tự nhiên của cặp đôi.

Định dạng JSON trả về PHẢI là đối tượng JSON duy nhất (không kèm markdown code block hoặc text giải thích):
{{
  "query": "ngữ cảnh ẩm thực / phong cách sau khi lọc quận và tiền",
  "parsed_districts": ["Quận 1", "Bình Thạnh"],
  "budget_max": 500000,
  "budget_type": "total" hoặc "per_person",
  "vibes": ["lãng mạn", "yên tĩnh", "view đẹp"],
  "activities": ["coffee", "dinner", "sightseeing"],
  "transport_mode": "motorcycle" hoặc "car" hoặc "walking",
  "start_time": "18:00",
  "num_stops": 3
}}

Nếu không có thông tin cụ thể cho trường nào, đặt giá trị null hoặc mảng rỗng.
TUYỆT ĐỐI KHÔNG BỊA ĐẶT THÔNG TIN.

Yêu cầu người dùng: "{natural_query}"
"""
        try:
            raw_text = self.generate_content(system_prompt, temperature=0.2)
            cleaned = raw_text.strip()
            if cleaned.startswith("```json"):
                cleaned = cleaned[7:]
            if cleaned.startswith("```"):
                cleaned = cleaned[3:]
            if cleaned.endswith("```"):
                cleaned = cleaned[:-3]
            return json.loads(cleaned.strip())
        except Exception as e:
            logger.error("Failed to parse intent via Gemini (%s).", type(e).__name__)
            # Fallback deterministic extractor
            return {
                "query": natural_query,
                "parsed_districts": [],
                "budget_max": None,
                "budget_type": "total",
                "vibes": [],
                "activities": ["coffee", "dinner"],
                "transport_mode": "motorcycle",
                "start_time": "18:00",
                "num_stops": 3,
            }

    def explain_recommendation(self, restaurant_name: str, category: str, district: str, couple_vibes: str) -> str:
        """Generate a personalized couple explanation for why this venue fits their date."""
        prompt = f"""Hãy viết lời giải thích ngắn gọn (2-3 câu, giọng ấm áp, tinh tế) vì sao quán '{restaurant_name}' (thể loại: {category}, tại {district}) là điểm đến lý tưởng cho cặp đôi mong muốn: '{couple_vibes}'. Tránh sáo rỗng, tập trung vào trải nghiệm thực tế."""
        try:
            return self.generate_content(prompt, temperature=0.5).strip()
        except Exception as e:
            logger.warning("Fallback explanation (%s).", type(e).__name__)
            return f"Không gian tại {restaurant_name} mang lại sự thoải mái và phù hợp cho trải nghiệm hẹn hò tại {district}."


gemini_service = GeminiService()
