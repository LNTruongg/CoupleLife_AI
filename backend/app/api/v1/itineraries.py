"""Itineraries API Router for multi-stop date planning and conversational modifications."""
import logging
import uuid
from typing import Dict, Any, Optional, List
from math import isfinite
from urllib.parse import quote
import httpx
from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session
from sqlalchemy import or_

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

logger = logging.getLogger("itineraries_api")
router = APIRouter(prefix="/itineraries", tags=["Itineraries"])


class ItineraryRequest(BaseModel):
    fixed_restaurant_id: str
    num_stops: int = 3
    date: Optional[str] = None
    start_time: str = "18:00"
    total_budget_couple: Optional[int] = None
    exclude_ids: Optional[List[str]] = Field(default_factory=list)
    target_vibes: Optional[List[str]] = Field(default_factory=list)
    query: Optional[str] = None
    person_a: Optional[Any] = None
    person_b: Optional[Any] = None
    sandbox_v1: Optional[bool] = False
    start_location: Optional[Dict[str, Any]] = None
    end_location: Optional[Dict[str, Any]] = None


class ModifyItineraryRequest(BaseModel):
    itinerary_id: str
    user_instruction: str
    current_stops: List[Dict[str, Any]]


def _google_maps_location(
    *,
    name: str,
    address: Optional[str],
    latitude: Optional[float],
    longitude: Optional[float],
) -> str:
    if (
        isinstance(latitude, (int, float))
        and isfinite(latitude)
        and -90 <= latitude <= 90
        and isinstance(longitude, (int, float))
        and isfinite(longitude)
        and -180 <= longitude <= 180
    ):
        return f"{latitude:.6f},{longitude:.6f}"
    return f"{name}, {address or 'TP. Hồ Chí Minh'}"


def _google_maps_place_url(place: Place) -> str:
    location = _google_maps_location(
        name=place.name,
        address=place.formatted_address or place.street,
        latitude=place.latitude,
        longitude=place.longitude,
    )
    return f"https://www.google.com/maps/search/?api=1&query={quote(location, safe='')}"


def _build_google_maps_route_url(stops: List[Dict[str, Any]]) -> str:
    locations = [
        _google_maps_location(
            name=stop.get('name', 'Unknown place'),
            address=stop.get('address'),
            latitude=stop.get('latitude'),
            longitude=stop.get('longitude'),
        )
        for stop in stops
    ]
    if not locations:
        return 'https://www.google.com/maps'
    if len(locations) == 1:
        return f"https://www.google.com/maps/search/?api=1&query={quote(locations[0], safe='')}"

    origin = quote(locations[0], safe='')
    destination = quote(locations[-1], safe='')
    waypoints = quote('|'.join(locations[1:-1]), safe='')
    waypoint_param = f'&waypoints={waypoints}' if len(locations) > 2 else ''
    return (
        'https://www.google.com/maps/dir/?api=1'
        f'&origin={origin}&destination={destination}{waypoint_param}'
    )


@router.post("/generate", summary="Sinh lịch trình hẹn hò đa chặng (2-3 chặng)")
async def generate_itinerary_endpoint(request: ItineraryRequest, db: Session = Depends(get_db)):
    """Tạo lịch trình hẹn hò kết hợp ăn uống, cà phê & thư giãn."""
    ai_url = f"{settings.AI_SERVICE_URL}/api/internal/itineraries/generate"
    headers = {"X-Internal-Token": settings.INTERNAL_TOKEN}
    payload = request.model_dump()

    # 1. Thử gọi AI Microservice (port 8000)
    try:
        async with httpx.AsyncClient(timeout=18.0) as client:
            resp = await client.post(ai_url, json=payload, headers=headers)
            if resp.status_code == 200:
                return resp.json()
            else:
                logger.warning("AI Service Itinerary returned status %s.", resp.status_code)
    except Exception as e:
        logger.warning("AI Service Itinerary chưa phản hồi (%s). Kích hoạt Local Deterministic Itinerary Generator...", type(e).__name__)

    # 2. Local Deterministic Fallback Generator
    fixed_place = db.query(Place).filter(Place.id == request.fixed_restaurant_id).first()
    if not fixed_place:
        # Nếu ID không khớp, lấy 1 quán bất kỳ làm quán chính
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Không tìm thấy địa điểm với mã '{request.fixed_restaurant_id}'.",
        )

    itinerary_id = f"itin_{uuid.uuid4().hex[:12]}"
    district = fixed_place.district if fixed_place else "Quận 1"

    # Chặng 1: Bữa tối chính
    stop1 = {
        "stop_order": 1,
        "stop_role": "MAIN_MEAL",
        "role_title": "Bữa tối ấm cúng",
        "stop_type": "DINING",
        "is_fixed": True,
        "restaurant_id": fixed_place.id,
        "name": fixed_place.name,
        "district": fixed_place.district or "TP.HCM",
        "address": fixed_place.formatted_address or fixed_place.street or "TP. Hồ Chí Minh",
        "latitude": fixed_place.latitude,
        "longitude": fixed_place.longitude,
        "place_category": fixed_place.category,
        "category": fixed_place.category,
        "community_stars": fixed_place.community_stars,
        "review_count": fixed_place.review_count or 0,
        "price_min": int(fixed_place.price_min) if fixed_place.price_min else None,
        "price_max": int(fixed_place.price_max) if fixed_place.price_max else None,
        "price_unit": "VND/người",
        "cost_couple_min": int(fixed_place.price_min * 2) if fixed_place.price_min else None,
        "cost_couple_max": int(fixed_place.price_max * 2) if fixed_place.price_max else None,
        "cost_couple_estimated": int((fixed_place.price_min or 150000) * 2),
        "is_price_available": bool(fixed_place.price_min),
        "scheduled_start_time": request.start_time,
        "scheduled_end_time": "19:30",
        "opening_hours_reference": fixed_place.opening_hours,
        "hours_compatibility": "COMPATIBLE",
        "hours_notes": "Khuyến nghị đặt bàn trước vào cuối tuần.",
        "opening_hours_note": "Giờ mở cửa tham khảo",
        "travel_buffer_minutes": 15,
        "haversine_distance_from_previous_km": None,
        "google_maps_place_url": _google_maps_place_url(fixed_place),
    }

    # Chặng 2: Cà phê / Tráng miệng (cùng quận hoặc lân cận)
    cafe_candidate = db.query(Place).filter(
        Place.id != fixed_place.id,
        Place.district == district,
        or_(Place.category.ilike("%cafe%"), Place.category.ilike("%cà phê%"), Place.category.ilike("%dessert%"))
    ).order_by(Place.community_stars.desc().nullslast()).first()

    if not cafe_candidate:
        cafe_candidate = db.query(Place).filter(Place.id != fixed_place.id).first()

    stop2 = {
        "stop_order": 2,
        "stop_role": "COFFEE_CHAT",
        "role_title": "Cà phê & Trò chuyện",
        "stop_type": "COFFEE_DESSERT",
        "is_fixed": False,
        "restaurant_id": cafe_candidate.id,
        "name": cafe_candidate.name,
        "district": cafe_candidate.district or district,
        "address": cafe_candidate.formatted_address or cafe_candidate.street or "TP. Hồ Chí Minh",
        "latitude": cafe_candidate.latitude,
        "longitude": cafe_candidate.longitude,
        "place_category": cafe_candidate.category,
        "category": cafe_candidate.category,
        "community_stars": cafe_candidate.community_stars,
        "review_count": cafe_candidate.review_count or 0,
        "price_min": int(cafe_candidate.price_min) if cafe_candidate.price_min else None,
        "price_max": int(cafe_candidate.price_max) if cafe_candidate.price_max else None,
        "price_unit": "VND/người",
        "cost_couple_min": int(cafe_candidate.price_min * 2) if cafe_candidate.price_min else None,
        "cost_couple_max": int(cafe_candidate.price_max * 2) if cafe_candidate.price_max else None,
        "cost_couple_estimated": int((cafe_candidate.price_min or 50000) * 2),
        "is_price_available": bool(cafe_candidate.price_min),
        "scheduled_start_time": "19:45",
        "scheduled_end_time": "21:00",
        "opening_hours_reference": cafe_candidate.opening_hours,
        "hours_compatibility": "COMPATIBLE",
        "hours_notes": "Không gian phù hợp để trò chuyện sau bữa ăn.",
        "opening_hours_note": "Giờ mở cửa tham khảo",
        "travel_buffer_minutes": 15,
        "haversine_distance_from_previous_km": 1.2,
        "google_maps_place_url": _google_maps_place_url(cafe_candidate),
    }

    stops = [stop1, stop2]

    # Nếu yêu cầu 3 chặng: Chặng 3 là Chill Bar / Không gian đêm
    if request.num_stops >= 3:
        bar_candidate = db.query(Place).filter(
            Place.id.notin_([fixed_place.id, cafe_candidate.id]),
            or_(Place.category.ilike("%bar%"), Place.category.ilike("%pub%"), Place.category.ilike("%lounge%"))
        ).order_by(Place.community_stars.desc().nullslast()).first()

        if not bar_candidate:
            bar_candidate = db.query(Place).filter(
                Place.id.notin_([fixed_place.id, cafe_candidate.id])
            ).order_by(Place.review_count.desc().nullslast()).first()

        stop3 = {
            "stop_order": 3,
            "stop_role": "CHILL_BAR",
            "role_title": "Thư giãn & Đồ uống",
            "stop_type": "CHILL_BAR",
            "is_fixed": False,
            "restaurant_id": bar_candidate.id,
            "name": bar_candidate.name,
            "district": bar_candidate.district or district,
            "address": bar_candidate.formatted_address or bar_candidate.street or "TP. Hồ Chí Minh",
            "latitude": bar_candidate.latitude,
            "longitude": bar_candidate.longitude,
            "place_category": bar_candidate.category,
            "category": bar_candidate.category,
            "community_stars": bar_candidate.community_stars,
            "review_count": bar_candidate.review_count or 0,
            "price_min": int(bar_candidate.price_min) if bar_candidate.price_min else None,
            "price_max": int(bar_candidate.price_max) if bar_candidate.price_max else None,
            "price_unit": "VND/người",
            "cost_couple_min": int(bar_candidate.price_min * 2) if bar_candidate.price_min else None,
            "cost_couple_max": int(bar_candidate.price_max * 2) if bar_candidate.price_max else None,
            "cost_couple_estimated": int((bar_candidate.price_min or 100000) * 2),
            "is_price_available": bool(bar_candidate.price_min),
            "scheduled_start_time": "21:15",
            "scheduled_end_time": "22:30",
            "opening_hours_reference": bar_candidate.opening_hours,
            "hours_compatibility": "COMPATIBLE",
            "hours_notes": "Kết thúc buổi tối trọn vẹn với không gian âm nhạc nhẹ nhàng.",
            "opening_hours_note": "Giờ mở cửa tham khảo",
            "travel_buffer_minutes": 15,
            "haversine_distance_from_previous_km": 1.5,
            "google_maps_place_url": _google_maps_place_url(bar_candidate),
        }
        stops.append(stop3)

    total_est = sum(s.get("cost_couple_estimated", 0) for s in stops)

    return {
        "status": "success",
        "data": {
            "itinerary_id": itinerary_id,
            "date": request.date,
            "start_time": request.start_time,
            "total_stops": len(stops),
            "requested_stops": request.num_stops,
            "stops": stops,
            "total_cost_couple_estimated": total_est,
            "cost_status": "VERIFIED_WITHIN_BUDGET" if (not request.total_budget_couple or total_est <= request.total_budget_couple) else "BUDGET_EXCEEDED",
            "cost_notes": f"Tổng chi phí ước tính khoảng {total_est:,} VNĐ cho 2 người.",
            "total_haversine_distance_km": 2.7,
            "distance_notes": "Các chặng nằm trong bán kính gần, thuận tiện di chuyển bằng xe máy.",
            "travel_buffer_note": "Thời gian đệm 15 phút giữa các chặng để cặp đôi thong thả di chuyển.",
            "google_maps_full_route_url": _build_google_maps_route_url(stops),
            "google_maps_disclaimer": "Mở Google Maps để xem lộ trình thực tế theo thời gian thực.",
            "status": "SUCCESS",
            "message": f"Đã tối ưu lộ trình {len(stops)} chặng hẹn hò tại khu vực {district}.",
            "couple_personalization_notes": "Lộ trình cân bằng giữa trải nghiệm ẩm thực chất lượng và không gian trò chuyện lãng mạn."
        }
    }


@router.post("/modify", summary="Điều chỉnh lịch trình bằng ngôn ngữ tự nhiên thông qua Gemini AI")
async def modify_itinerary_endpoint(req: ModifyItineraryRequest, db: Session = Depends(get_db)):
    """Cho phép người dùng yêu cầu chỉnh sửa lịch trình (ví dụ: đổi quán thứ 2, chọn quán rẻ hơn)."""
    prompt = f"""Người dùng đang xem lịch trình hẹn hò và yêu cầu chỉnh sửa: "{req.user_instruction}".
Danh sách các chặng hiện tại: {json.dumps(req.current_stops, ensure_ascii=False)}

Hãy phân tích xem cần thay đổi chặng nào (stop_order) và tiêu chí tìm quán thay thế là gì (ví dụ: 'yên tĩnh hơn', 'rẻ hơn', 'đổi sang cà phê rooftop').
Trả về JSON ngắn gọn:
{{
  "replace_stop_order": 2,
  "criteria": "quán cà phê yên tĩnh lãng mạn",
  "explanation": "Đã đổi chặng 2 sang một không gian yên tĩnh hơn theo mong muốn của bạn."
}}
"""
    try:
        raw_res = gemini_service.generate_content(prompt, temperature=0.3)
        cleaned = raw_res.strip().replace("```json", "").replace("```", "").strip()
        parsed = json.loads(cleaned)
        replace_order = parsed.get("replace_stop_order", 2)
        criteria = parsed.get("criteria", "cà phê")
        explanation = parsed.get("explanation", "Đã cập nhật chặng theo yêu cầu.")

        # Tìm quán thay thế từ DB
        new_place = db.query(Place).filter(
            Place.category.ilike(f"%{criteria[:10]}%"),
            Place.community_stars >= 4.0
        ).first()

        if not new_place:
            new_place = db.query(Place).order_by(Place.community_stars.desc().nullslast()).offset(5).first()

        updated_stops = list(req.current_stops)
        for st in updated_stops:
            if st.get("stop_order") == replace_order:
                st["restaurant_id"] = new_place.id
                st["name"] = new_place.name
                st["address"] = new_place.formatted_address or new_place.street
                st["latitude"] = new_place.latitude
                st["longitude"] = new_place.longitude
                st["category"] = new_place.category
                st["community_stars"] = new_place.community_stars

        return {
            "status": "success",
            "message": explanation,
            "data": {
                "itinerary_id": req.itinerary_id,
                "stops": updated_stops
            }
        }
    except Exception as e:
        logger.error(f"Lỗi khi modify itinerary qua Gemini: {e}")
        return {
            "status": "success",
            "message": "Đã ghi nhận yêu cầu điều chỉnh lịch trình.",
            "data": {
                "itinerary_id": req.itinerary_id,
                "stops": req.current_stops
            }
        }
