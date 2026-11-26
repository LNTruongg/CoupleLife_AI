"""SQLAlchemy ORM Model for POI (Places) supporting all 9 attribute groups and transparent missing-data handling."""
from datetime import datetime, timezone
from typing import Optional, Dict, Any, List
from sqlalchemy import (
    Column, String, Integer, Float, Boolean, Text, DateTime, JSON, Index, BigInteger
)

try:
    from backend.app.core.database import Base
except ImportError:
    from app.core.database import Base


class Place(Base):
    """Extensible POI Table accommodating verified production data and raw OSM discovery data."""
    __tablename__ = "places"

    # =========================================================================
    # Group A: Identity
    # =========================================================================
    id = Column(String(64), primary_key=True, index=True)
    osm_id = Column(BigInteger, nullable=True, index=True)
    osm_type = Column(String(16), nullable=True)  # 'node', 'way', 'relation'
    name = Column(String(255), nullable=False, index=True)
    brand = Column(String(128), nullable=True, index=True)
    category = Column(String(64), nullable=False, index=True)  # cafe, restaurant, dessert, bar, etc.
    subcategory = Column(String(128), nullable=True)
    description = Column(Text, nullable=True)

    # =========================================================================
    # Group B: Location
    # =========================================================================
    latitude = Column(Float, nullable=True, index=True)
    longitude = Column(Float, nullable=True, index=True)
    street = Column(String(255), nullable=True)
    house_number = Column(String(32), nullable=True)
    ward = Column(String(128), nullable=True)
    district = Column(String(64), nullable=True, index=True)
    city = Column(String(64), nullable=False, default="TP. Hồ Chí Minh")
    country = Column(String(64), nullable=False, default="VN")
    formatted_address = Column(Text, nullable=True)

    # =========================================================================
    # Group C: Pricing
    # =========================================================================
    price_min = Column(Float, nullable=True)
    price_max = Column(Float, nullable=True)
    currency = Column(String(8), nullable=False, default="VND")
    price_level = Column(Integer, nullable=True)  # 1 to 4
    price_per_person = Column(Float, nullable=True)
    price_source = Column(String(64), nullable=True)
    price_confidence = Column(Float, nullable=True)
    price_updated_at = Column(DateTime, nullable=True)

    # =========================================================================
    # Group D: Reviews & Ratings
    # =========================================================================
    rating = Column(Float, nullable=True)  # Raw source rating
    review_count = Column(Integer, nullable=True)
    bayes_rating = Column(Float, nullable=True)  # Bayesian smoothed (scale 1-10)
    community_stars = Column(Float, nullable=True)  # 5-star normalized
    rating_source = Column(String(64), nullable=True)
    rating_updated_at = Column(DateTime, nullable=True)

    # =========================================================================
    # Group E: Operating Information
    # =========================================================================
    opening_hours = Column(String(128), nullable=True)
    opening_hours_raw = Column(Text, nullable=True)
    phone = Column(String(32), nullable=True)
    website = Column(String(512), nullable=True)
    email = Column(String(128), nullable=True)
    image_url = Column(String(512), nullable=True)
    social_links = Column(JSON, nullable=True)

    # =========================================================================
    # Group F: Atmosphere & Experience (ABSA Scores 0.0 to 1.0)
    # =========================================================================
    food_score = Column(Float, nullable=True)
    date_score = Column(Float, nullable=True)
    couple_score = Column(Float, nullable=True)
    quietness_score = Column(Float, nullable=True)
    romantic_score = Column(Float, nullable=True)
    crowdedness_score = Column(Float, nullable=True)
    privacy_score = Column(Float, nullable=True)
    scenery_score = Column(Float, nullable=True)
    comfort_score = Column(Float, nullable=True)
    atmosphere_metadata = Column(JSON, nullable=True)

    # =========================================================================
    # Group G: Activities & Facilities
    # =========================================================================
    cuisine = Column(String(128), nullable=True)
    indoor = Column(Boolean, nullable=True)
    outdoor = Column(Boolean, nullable=True)
    parking = Column(String(64), nullable=True)
    air_conditioning = Column(Boolean, nullable=True)
    wifi = Column(Boolean, nullable=True)
    live_music = Column(Boolean, nullable=True)
    pet_friendly = Column(Boolean, nullable=True)
    accessibility = Column(Boolean, nullable=True)

    # =========================================================================
    # Group H: Planning Metadata
    # =========================================================================
    estimated_visit_minutes = Column(Integer, nullable=True, default=90)
    best_time_to_visit = Column(String(64), nullable=True)
    suitable_for_date = Column(Boolean, nullable=False, default=True)
    tier = Column(String(32), nullable=False, default="tier_1_ranked", index=True)
    data_status = Column(String(32), nullable=False, default="ranking_ready", index=True)
    tags = Column(JSON, nullable=True)

    # =========================================================================
    # Group I: Data Provenance & Tracking
    # =========================================================================
    source_origin = Column(String(64), nullable=False, default="production_foody")
    source_license = Column(String(64), nullable=False, default="Proprietary")
    source_url = Column(String(512), nullable=True)
    created_at = Column(DateTime, nullable=False, default=lambda: datetime.now(timezone.utc))
    updated_at = Column(DateTime, nullable=False, default=lambda: datetime.now(timezone.utc), onupdate=lambda: datetime.now(timezone.utc))
    raw_tags = Column(JSON, nullable=True)  # Stores all original OSM tags for non-destructive archiving

    __table_args__ = (
        Index("idx_places_coords", "latitude", "longitude"),
        Index("idx_places_category_district", "category", "district"),
        Index("idx_places_tier_status", "tier", "data_status"),
    )

    def to_dict(self) -> Dict[str, Any]:
        """Convert entity to a clean dictionary matching the API presentation contract."""
        return {
            "id": self.id,
            "osm_id": self.osm_id,
            "osm_type": self.osm_type,
            "name": self.name,
            "brand": self.brand,
            "category": self.category,
            "subcategory": self.subcategory,
            "description": self.description,
            "latitude": self.latitude,
            "longitude": self.longitude,
            "street": self.street,
            "house_number": self.house_number,
            "ward": self.ward,
            "district": self.district,
            "city": self.city,
            "country": self.country,
            "formatted_address": self.formatted_address,
            "price_min": self.price_min,
            "price_max": self.price_max,
            "currency": self.currency,
            "price_level": self.price_level,
            "price_per_person": self.price_per_person,
            "price_source": self.price_source,
            "price_confidence": self.price_confidence,
            "rating": self.rating,
            "review_count": self.review_count,
            "bayes_rating": self.bayes_rating,
            "community_stars": self.community_stars,
            "rating_source": self.rating_source,
            "opening_hours": self.opening_hours,
            "opening_hours_raw": self.opening_hours_raw,
            "phone": self.phone,
            "website": self.website,
            "email": self.email,
            "image_url": self.image_url,
            "social_links": self.social_links,
            "food_score": self.food_score,
            "date_score": self.date_score,
            "couple_score": self.couple_score,
            "quietness_score": self.quietness_score,
            "romantic_score": self.romantic_score,
            "crowdedness_score": self.crowdedness_score,
            "privacy_score": self.privacy_score,
            "scenery_score": self.scenery_score,
            "comfort_score": self.comfort_score,
            "atmosphere_metadata": self.atmosphere_metadata,
            "cuisine": self.cuisine,
            "indoor": self.indoor,
            "outdoor": self.outdoor,
            "parking": self.parking,
            "air_conditioning": self.air_conditioning,
            "wifi": self.wifi,
            "live_music": self.live_music,
            "pet_friendly": self.pet_friendly,
            "accessibility": self.accessibility,
            "estimated_visit_minutes": self.estimated_visit_minutes,
            "best_time_to_visit": self.best_time_to_visit,
            "suitable_for_date": self.suitable_for_date,
            "tier": self.tier,
            "data_status": self.data_status,
            "tags": self.tags or [],
            "source_origin": self.source_origin,
            "source_license": self.source_license,
            "source_url": self.source_url,
            "created_at": self.created_at.isoformat() if self.created_at else None,
            "updated_at": self.updated_at.isoformat() if self.updated_at else None,
        }
