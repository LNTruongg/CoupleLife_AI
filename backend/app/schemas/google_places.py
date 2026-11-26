from typing import List, Literal, Optional

from pydantic import BaseModel, ConfigDict, Field


class GooglePlaceResolutionPoi(BaseModel):
    model_config = ConfigDict(extra="forbid")

    poi_id: str = Field(..., min_length=1, max_length=200)
    name: str = Field(..., min_length=1, max_length=300)
    latitude: float = Field(..., ge=-90.0, le=90.0)
    longitude: float = Field(..., ge=-180.0, le=180.0)
    category: Optional[str] = Field(default=None, max_length=100)
    address: Optional[str] = Field(default=None, max_length=500)


class GooglePlaceResolutionRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    pois: List[GooglePlaceResolutionPoi] = Field(..., min_length=1, max_length=20)


class GooglePlaceResolutionResult(BaseModel):
    poi_id: str
    status: Literal["matched", "ambiguous", "not_found", "unavailable"]
    google_place_id: Optional[str] = None
    confidence: Optional[float] = Field(default=None, ge=0.0, le=1.0)
    method: Optional[str] = None
    reason: Optional[str] = None


class GooglePlaceResolutionResponse(BaseModel):
    results: List[GooglePlaceResolutionResult]
