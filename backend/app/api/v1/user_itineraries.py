"""Saved Itineraries Router for Authenticated Users.
Provides full CRUD (Create, List, Detail, Update/Patch, Delete) with strict user isolation (RBAC).
"""
from datetime import datetime, timezone
from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

try:
    from backend.app.core.database import get_db
    from backend.app.models.user import User
    from backend.app.models.saved_itinerary import SavedItinerary
    from backend.app.schemas.saved_itinerary import (
        CreateSavedItineraryRequest,
        UpdateSavedItineraryRequest,
        SavedItinerarySummaryResponse,
        SavedItineraryDetailResponse,
    )
    from backend.app.api.deps import get_current_user
except ImportError:
    from app.core.database import get_db
    from app.models.user import User
    from app.models.saved_itinerary import SavedItinerary
    from app.schemas.saved_itinerary import (
        CreateSavedItineraryRequest,
        UpdateSavedItineraryRequest,
        SavedItinerarySummaryResponse,
        SavedItineraryDetailResponse,
    )
    from app.api.deps import get_current_user

router = APIRouter(prefix="/users/itineraries", tags=["Saved Itineraries"])


@router.post("", response_model=dict, status_code=status.HTTP_201_CREATED)
def create_itinerary(
    payload: CreateSavedItineraryRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """Save a complete date itinerary snapshot for the authenticated user."""
    # Ensure stops count is populated from payload or snapshot
    total_stops = payload.total_stops or 0
    if total_stops == 0 and isinstance(payload.itinerary_data, dict):
        stops = payload.itinerary_data.get("stops")
        if isinstance(stops, list):
            total_stops = len(stops)

    saved = SavedItinerary(
        user_id=current_user.id,
        title=payload.title,
        trip_date=payload.trip_date,
        start_time=payload.start_time,
        total_stops=total_stops,
        total_cost_min=payload.total_cost_min,
        total_cost_max=payload.total_cost_max,
        total_distance_km=payload.total_distance_km,
        notes=payload.notes,
        itinerary_data=payload.itinerary_data,
    )
    db.add(saved)
    db.commit()
    db.refresh(saved)

    return {
        "status": "success",
        "message": "Đã lưu lịch trình thành công.",
        "data": saved.to_detail_dict()
    }


@router.get("", response_model=dict)
def list_user_itineraries(
    page: int = Query(1, ge=1, description="Page number (1-indexed)"),
    size: int = Query(20, ge=1, le=100, description="Items per page"),
    sort: str = Query("createdAt,desc", description="Sort parameter"),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """List saved itineraries of the authenticated user (strict user isolation)."""
    query = db.query(SavedItinerary).filter(SavedItinerary.user_id == current_user.id)

    # Sorting
    if "asc" in sort.lower():
        query = query.order_by(SavedItinerary.created_at.asc())
    else:
        query = query.order_by(SavedItinerary.created_at.desc())

    total = query.count()
    offset = (page - 1) * size
    items = query.offset(offset).limit(size).all()

    return {
        "status": "success",
        "total": total,
        "page": page,
        "size": size,
        "data": [item.to_summary_dict() for item in items]
    }


@router.get("/{itinerary_id}", response_model=dict)
def get_itinerary_detail(
    itinerary_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """Retrieve full saved itinerary detail with complete snapshot for reuse."""
    itinerary = db.query(SavedItinerary).filter(SavedItinerary.id == itinerary_id).first()
    if not itinerary or itinerary.user_id != current_user.id:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Lịch trình không tồn tại hoặc bạn không có quyền truy cập."
        )

    return {
        "status": "success",
        "data": itinerary.to_detail_dict()
    }


@router.patch("/{itinerary_id}", response_model=dict)
def update_itinerary(
    itinerary_id: str,
    payload: UpdateSavedItineraryRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """Update title, notes, or snapshot of an existing saved itinerary."""
    itinerary = db.query(SavedItinerary).filter(SavedItinerary.id == itinerary_id).first()
    if not itinerary or itinerary.user_id != current_user.id:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Lịch trình không tồn tại hoặc bạn không có quyền truy cập."
        )

    if payload.title is not None and payload.title.strip():
        itinerary.title = payload.title.strip()
    if payload.trip_date is not None:
        itinerary.trip_date = payload.trip_date
    if payload.start_time is not None:
        itinerary.start_time = payload.start_time
    if payload.total_stops is not None:
        itinerary.total_stops = payload.total_stops
    if payload.total_cost_min is not None:
        itinerary.total_cost_min = payload.total_cost_min
    if payload.total_cost_max is not None:
        itinerary.total_cost_max = payload.total_cost_max
    if payload.total_distance_km is not None:
        itinerary.total_distance_km = payload.total_distance_km
    if payload.notes is not None:
        itinerary.notes = payload.notes
    if payload.itinerary_data is not None:
        itinerary.itinerary_data = payload.itinerary_data

    itinerary.updated_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(itinerary)

    return {
        "status": "success",
        "message": "Đã cập nhật lịch trình thành công.",
        "data": itinerary.to_detail_dict()
    }


@router.delete("/{itinerary_id}", response_model=dict)
def delete_itinerary(
    itinerary_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """Delete a saved itinerary owned by the authenticated user."""
    itinerary = db.query(SavedItinerary).filter(SavedItinerary.id == itinerary_id).first()
    if not itinerary or itinerary.user_id != current_user.id:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Lịch trình không tồn tại hoặc bạn không có quyền truy cập."
        )

    db.delete(itinerary)
    db.commit()

    return {
        "status": "success",
        "message": "Đã xóa lịch trình thành công."
    }
