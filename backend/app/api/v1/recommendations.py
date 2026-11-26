"""Recommendations API Router connecting Frontend to AI Recommendation Engine with DB fallback."""
import logging
from typing import Dict, Any, Optional, List
import httpx
from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session
from sqlalchemy import or_, and_

try:
    from backend.app.core.config import settings
    from backend.app.core.database import get_db
    from backend.app.models.place import Place
    from backend.app.services.gemini_service import gemini_service
except ImportError:
    from app.core.config import settings
    from app.core.database import get_db
    from app.models.place import Place
    from app.services.gemini_service import gemini_service

logger = logging.getLogger("recommendations_api")
router = APIRouter(prefix="/recommendations", tags=["Recommendations"])


class PersonWeightsInput(BaseModel):
    couple_score: Optional[float] = None
    price_fit: Optional[float] = None
    distance_km: Optional[float] = None
    semantic_match: Optional[float] = None
    personality_fit: Optional[float] = None


class PersonInput(BaseModel):
    name: str = "Bạn A"
    district: Optional[str] = None
    latitude: Optional[float] = None
    longitude: Optional[float] = None
    budget_max: Optional[float] = None
    weights: Optional[PersonWeightsInput] = None


class RecommendationRequest(BaseModel):
    query: str
    person_a: PersonInput
    person_b: PersonInput
    limit: int = 10
    use_llm: bool = False
    sandbox_v1: Optional[bool] = False
    start_location: Optional[Dict[str, Any]] = None
    end_location: Optional[Dict[str, Any]] = None
    start_time: Optional[str] = None


@router.post("", summary="Đề xuất địa điểm hẹn hò tối ưu cho cặp đôi")
async def create_recommendation(request: RecommendationRequest, db: Session = Depends(get_db)):
    """Đề xuất địa điểm hẹn hò bằng AI Microservice, có fallback DB nếu AI service bận."""
    ai_url = f"{settings.AI_SERVICE_URL}/api/internal/recommend"
    headers = {"X-Internal-Token": settings.INTERNAL_TOKEN}
    payload = request.model_dump()

    # 1. Thử gọi AI Microservice (port 8000)
    try:
        async with httpx.AsyncClient(timeout=15.0) as client:
            resp = await client.post(ai_url, json=payload, headers=headers)
            if resp.status_code == 200:
                ai_data = resp.json()
                # Nếu use_llm=True và Gemini có sẵn, bổ sung giải thích từ Gemini
                if request.use_llm and "data" in ai_data and "items" in ai_data["data"]:
                    items = ai_data["data"]["items"]
                    for it in items[:3]:
                        if not it.get("explanation") or "tối ưu" in it.get("explanation", "").lower():
                            it["explanation"] = gemini_service.explain_recommendation(
                                it.get("name", "Quán"),
                                it.get("category", "Ẩm thực"),
                                it.get("district", "TP.HCM"),
                                request.query
                            )
                return ai_data
            else:
                logger.warning("AI Service returned status %s.", resp.status_code)
    except Exception as e:
        logger.warning("Không thể kết nối trực tiếp đến AI Service (%s). Kích hoạt Local DB Fallback Engine...", type(e).__name__)

    # 2. Local Database Fallback Recommendation Engine
    # Đảm bảo hệ sinh thái vẫn chạy mượt mà ngay cả khi AI microservice chưa khởi động
    query_text = request.query.strip().lower()
    districts = []
    for d in ["Quận 1", "Quận 3", "Bình Thạnh", "Quận 2", "Thảo Điền", "Quận 7", "Quận 10", "Phú Nhuận", "Tân Bình", "Gò Vấp"]:
        if d.lower() in query_text:
            districts.append(d)
    if not districts:
        if request.person_a.district:
            districts.append(request.person_a.district)
        if request.person_b.district and request.person_b.district not in districts:
            districts.append(request.person_b.district)

    shared_budget = None
    budgets = [b for b in (request.person_a.budget_max, request.person_b.budget_max) if b]
    if budgets:
        shared_budget = min(budgets)

    db_q = db.query(Place)
    if districts:
        db_q = db_q.filter(or_(*[Place.district.ilike(f"%{d}%") for d in districts]))

    if shared_budget:
        db_q = db_q.filter(or_(Place.price_min <= shared_budget, Place.price_min.is_(None)))

    places = db_q.order_by(
        Place.couple_score.desc().nullslast(),
        Place.community_stars.desc().nullslast()
    ).limit(request.limit).all()

    # Nếu lọc quá chặt không có quán, lấy quán top rating chung
    if not places:
        places = db.query(Place).order_by(
            Place.community_stars.desc().nullslast(),
            Place.review_count.desc().nullslast()
        ).limit(request.limit).all()

    items = []
    for idx, p in enumerate(places, 1):
        explanation = f"Không gian tại {p.name} phù hợp với tiêu chí hẹn hò tại {p.district or 'TP.HCM'}."
        items.append({
            "rank": idx,
            "restaurant_id": p.id,
            "name": p.name,
            "district": p.district or "TP. Hồ Chí Minh",
            "address": p.formatted_address or p.street or "TP. Hồ Chí Minh",
            "latitude": p.latitude,
            "longitude": p.longitude,
            "price_min": int(p.price_min) if p.price_min else None,
            "price_max": int(p.price_max) if p.price_max else None,
            "community_stars": p.community_stars,
            "review_count": p.review_count or 0,
            "opening_hours": p.opening_hours,
            "category": p.category,
            "group_score": p.couple_score or 0.85,
            "food_score": p.food_score or 0.80,
            "date_score": p.date_score or 0.82,
            "tradeoff_label": None,
            "explanation": explanation,
            "highlight_aspects": ["không gian hẹn hò", "ẩm thực"],
            "tier": p.tier,
            "data_status": p.data_status,
            "source_license": p.source_license,
            "price_status": "Chưa có thông tin giá" if not p.price_min else None,
            "rating_status": "Chưa có đánh giá cộng đồng" if not p.community_stars else None,
        })

    return {
        "status": "success",
        "message": "Đề xuất địa điểm hẹn hò thành công",
        "data": {
            "query_summary": {
                "parsed_districts": districts,
                "shared_budget": shared_budget,
                "fairness_score": 0.90,
                "semantic_query": request.query
            },
            "items": items,
            "debug_log": {"source": "database_engine_fallback"}
        }
    }
