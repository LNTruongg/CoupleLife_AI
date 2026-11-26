"""Places API Router for POI discovery, search, and filtering."""
import logging
from typing import Optional, List
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session
from sqlalchemy import or_, and_

try:
    from backend.app.core.database import get_db
    from backend.app.models.place import Place
    from backend.app.schemas.place import PlaceResponse, PlaceListResponse
except ImportError:
    from app.core.database import get_db
    from app.models.place import Place
    from app.schemas.place import PlaceResponse, PlaceListResponse

logger = logging.getLogger("places_api")
router = APIRouter(prefix="/places", tags=["Places"])


@router.get("", response_model=PlaceListResponse, summary="Danh sách địa điểm có phân trang và lọc")
def list_places(
    page: int = Query(1, ge=1, description="Trang hiện tại"),
    limit: int = Query(20, ge=1, le=100, description="Số lượng mỗi trang"),
    district: Optional[str] = Query(None, description="Lọc theo quận/huyện"),
    category: Optional[str] = Query(None, description="Lọc theo thể loại"),
    tier: Optional[str] = Query(None, description="Lọc theo tier (tier_1_ranked, tier_2_discovery)"),
    min_rating: Optional[float] = Query(None, ge=1.0, le=5.0, description="Đánh giá sao tối thiểu"),
    max_price: Optional[float] = Query(None, ge=0, description="Mức giá tối đa"),
    db: Session = Depends(get_db)
):
    query = db.query(Place)

    if district:
        query = query.filter(Place.district.ilike(f"%{district}%"))
    if category:
        query = query.filter(or_(Place.category.ilike(f"%{category}%"), Place.cuisine.ilike(f"%{category}%")))
    if tier:
        query = query.filter(Place.tier == tier)
    if min_rating is not None:
        query = query.filter(Place.community_stars >= min_rating)
    if max_price is not None:
        query = query.filter(or_(Place.price_max <= max_price, Place.price_min <= max_price))

    total = query.count()
    offset = (page - 1) * limit
    places = query.order_by(Place.community_stars.desc().nullslast()).offset(offset).limit(limit).all()

    return PlaceListResponse(
        total=total,
        page=page,
        limit=limit,
        items=[PlaceResponse.model_validate(p.to_dict()) for p in places]
    )


@router.get("/search", response_model=List[PlaceResponse], summary="Tìm kiếm địa điểm theo tên hoặc địa chỉ")
def search_places(
    q: str = Query(..., min_length=1, description="Từ khóa tìm kiếm"),
    limit: int = Query(15, ge=1, le=50),
    db: Session = Depends(get_db)
):
    keyword = f"%{q.strip()}%"
    places = db.query(Place).filter(
        or_(
            Place.name.ilike(keyword),
            Place.formatted_address.ilike(keyword),
            Place.category.ilike(keyword),
            Place.district.ilike(keyword),
        )
    ).limit(limit).all()

    return [PlaceResponse.model_validate(p.to_dict()) for p in places]


@router.get("/{place_id}", response_model=PlaceResponse, summary="Chi tiết địa điểm theo ID")
def get_place_detail(place_id: str, db: Session = Depends(get_db)):
    place = db.query(Place).filter(Place.id == place_id).first()
    if not place:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Không tìm thấy địa điểm với mã '{place_id}'."
        )
    return PlaceResponse.model_validate(place.to_dict())
