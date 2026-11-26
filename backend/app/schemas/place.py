"""Pydantic Schemas for Place and POI presentation."""
from typing import Optional, List, Dict, Any
from pydantic import BaseModel, Field, ConfigDict


class PlaceResponse(BaseModel):
    id: str
    osm_id: Optional[int] = None
    osm_type: Optional[str] = None
    name: str
    brand: Optional[str] = None
    category: str
    subcategory: Optional[str] = None
    description: Optional[str] = None
    latitude: Optional[float] = None
    longitude: Optional[float] = None
    street: Optional[str] = None
    house_number: Optional[str] = None
    ward: Optional[str] = None
    district: Optional[str] = None
    city: str = "TP. Hồ Chí Minh"
    country: str = "VN"
    formatted_address: Optional[str] = None
    price_min: Optional[float] = None
    price_max: Optional[float] = None
    currency: str = "VND"
    price_level: Optional[int] = None
    price_per_person: Optional[float] = None
    price_source: Optional[str] = None
    price_confidence: Optional[float] = None
    rating: Optional[float] = None
    review_count: Optional[int] = 0
    bayes_rating: Optional[float] = None
    community_stars: Optional[float] = None
    rating_source: Optional[str] = None
    opening_hours: Optional[str] = None
    phone: Optional[str] = None
    website: Optional[str] = None
    image_url: Optional[str] = None
    food_score: Optional[float] = None
    date_score: Optional[float] = None
    couple_score: Optional[float] = None
    quietness_score: Optional[float] = None
    romantic_score: Optional[float] = None
    crowdedness_score: Optional[float] = None
    privacy_score: Optional[float] = None
    scenery_score: Optional[float] = None
    comfort_score: Optional[float] = None
    cuisine: Optional[str] = None
    indoor: Optional[bool] = None
    outdoor: Optional[bool] = None
    parking: Optional[str] = None
    air_conditioning: Optional[bool] = None
    wifi: Optional[bool] = None
    live_music: Optional[bool] = None
    pet_friendly: Optional[bool] = None
    accessibility: Optional[bool] = None
    estimated_visit_minutes: Optional[int] = 90
    best_time_to_visit: Optional[str] = None
    suitable_for_date: bool = True
    tier: str = "tier_1_ranked"
    data_status: str = "ranking_ready"
    tags: List[str] = Field(default_factory=list)
    source_origin: str = "production_foody"
    source_license: str = "Proprietary"

    model_config = ConfigDict(from_attributes=True)


class PlaceListResponse(BaseModel):
    total: int
    page: int
    limit: int
    items: List[PlaceResponse]
