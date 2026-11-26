"""Pydantic Schemas for Saved Itineraries."""
import json
from typing import Optional, Dict, Any, List
from pydantic import BaseModel, Field, field_validator, ConfigDict


MAX_SNAPSHOT_BYTES = 2_097_152  # 2MB


class CreateSavedItineraryRequest(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    title: str = Field(..., min_length=1, max_length=255)
    trip_date: Optional[str] = Field(default=None, alias="tripDate")
    start_time: Optional[str] = Field(default=None, alias="startTime")
    total_stops: Optional[int] = Field(default=0, alias="totalStops")
    total_cost_min: Optional[float] = Field(default=None, alias="totalCostMin")
    total_cost_max: Optional[float] = Field(default=None, alias="totalCostMax")
    total_distance_km: Optional[float] = Field(default=None, alias="totalDistanceKm")
    notes: Optional[str] = None
    itinerary_data: Dict[str, Any] = Field(..., alias="itineraryData")

    @field_validator("title")
    @classmethod
    def clean_title(cls, v: str) -> str:
        clean = v.strip()
        if not clean:
            raise ValueError("Tên lịch trình không được để trống")
        return clean

    @field_validator("itinerary_data")
    @classmethod
    def validate_snapshot(cls, v: Dict[str, Any]) -> Dict[str, Any]:
        if not v or not isinstance(v, dict):
            raise ValueError("Dữ liệu snapshot lịch trình không được để trống")
        try:
            dumped = json.dumps(v)
            if len(dumped) > MAX_SNAPSHOT_BYTES:
                raise ValueError("Dung lượng snapshot vượt quá giới hạn cho phép (2MB)")
        except (TypeError, ValueError) as e:
            raise ValueError(f"Dữ liệu snapshot không hợp lệ: {e}")
        return v


class UpdateSavedItineraryRequest(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    title: Optional[str] = Field(default=None, max_length=255)
    trip_date: Optional[str] = Field(default=None, alias="tripDate")
    start_time: Optional[str] = Field(default=None, alias="startTime")
    total_stops: Optional[int] = Field(default=None, alias="totalStops")
    total_cost_min: Optional[float] = Field(default=None, alias="totalCostMin")
    total_cost_max: Optional[float] = Field(default=None, alias="totalCostMax")
    total_distance_km: Optional[float] = Field(default=None, alias="totalDistanceKm")
    notes: Optional[str] = None
    itinerary_data: Optional[Dict[str, Any]] = Field(default=None, alias="itineraryData")


class SavedItinerarySummaryResponse(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    id: str
    title: str
    trip_date: Optional[str] = None
    start_time: Optional[str] = None
    total_stops: int = 0
    total_cost_min: Optional[float] = None
    total_cost_max: Optional[float] = None
    total_distance_km: Optional[float] = None
    notes: Optional[str] = None
    created_at: Optional[str] = None
    updated_at: Optional[str] = None


class SavedItineraryDetailResponse(SavedItinerarySummaryResponse):
    itinerary_data: Dict[str, Any]
