import math
from typing import Dict, List, Literal, Optional, Tuple

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator


class RoutePoiLineString(BaseModel):
    model_config = ConfigDict(extra="forbid")

    type: Literal["LineString"]
    coordinates: List[Tuple[float, float]] = Field(..., min_length=2)

    @field_validator("coordinates")
    @classmethod
    def validate_coordinates(
        cls, coordinates: List[Tuple[float, float]]
    ) -> List[Tuple[float, float]]:
        for longitude, latitude in coordinates:
            if (
                not math.isfinite(longitude)
                or not math.isfinite(latitude)
                or not -180.0 <= longitude <= 180.0
                or not -90.0 <= latitude <= 90.0
            ):
                raise ValueError("Coordinates must be valid [longitude, latitude] positions.")
        return coordinates


class RoutePoiDiscoveryRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    geometry: RoutePoiLineString
    corridor_radius_meters: float = Field(
        default=1500.0,
        ge=0.0,
        le=50_000.0,
        description="Corridor search radius in meters around the route geometry (default: 1500.0m).",
    )
    categories: Optional[List[str]] = None
    preferred_categories: Optional[List[str]] = None
    preference_query: Optional[str] = Field(default=None, max_length=300)
    limit: Optional[int] = Field(
        default=None,
        ge=1,
        le=500,
        description="Optional maximum number of POIs to return.",
    )

    @field_validator("corridor_radius_meters")
    @classmethod
    def validate_finite_radius(cls, radius: float) -> float:
        if not math.isfinite(radius):
            raise ValueError("Corridor radius must be finite.")
        return radius

    @field_validator("categories", "preferred_categories")
    @classmethod
    def normalize_categories(
        cls, categories: Optional[List[str]]
    ) -> Optional[List[str]]:
        if categories is None:
            return None
        cleaned = list(dict.fromkeys(value.strip() for value in categories if value.strip()))
        return cleaned or None

    @field_validator("preference_query")
    @classmethod
    def normalize_preference_query(cls, query: Optional[str]) -> Optional[str]:
        if query is None:
            return None
        cleaned = query.strip()
        return cleaned or None


class RoutePoiCandidate(BaseModel):
    poi_id: Optional[str] = None
    source_provider: Optional[str] = Field(default=None, exclude_if=lambda value: value is None)
    osm_id: Optional[int] = Field(default=None, ge=1, exclude_if=lambda value: value is None)
    osm_type: Optional[Literal["node", "way", "relation"]] = Field(
        default=None, exclude_if=lambda value: value is None
    )
    name: Optional[str] = None
    category: Optional[str] = None
    address: Optional[str] = None
    district: Optional[str] = None
    latitude: float = Field(..., ge=-90.0, le=90.0)
    longitude: float = Field(..., ge=-180.0, le=180.0)
    price_min: Optional[int] = None
    price_max: Optional[int] = None
    price_mid: Optional[int] = None
    community_stars: Optional[float] = None
    review_count: Optional[int] = None
    couple_score: Optional[float] = Field(default=None, ge=0.0, le=1.0)
    opening_hours: Optional[str] = None
    distance_to_route_meters: float = Field(..., ge=0.0)
    nearest_route_coordinate: Tuple[float, float]
    nearest_segment_index: int = Field(..., ge=0)
    rank: Optional[int] = Field(default=None, ge=1)
    ranking_score: Optional[float] = Field(default=None, ge=0.0, le=1.0)
    score_breakdown: Dict[str, Optional[float]] = Field(default_factory=dict)
    effective_weights: Dict[str, float] = Field(default_factory=dict)
    quality_source: Optional[Literal["bayesian_rating", "couple_score", "neutral_prior"]] = None
    route_progress: Optional[float] = Field(default=None, ge=0.0, le=1.0)
    reason_tags: List[str] = Field(default_factory=list)

    @field_validator(
        "latitude",
        "longitude",
        "community_stars",
        "distance_to_route_meters",
        "ranking_score",
        "route_progress",
    )
    @classmethod
    def validate_finite_candidate_numbers(
        cls, value: Optional[float]
    ) -> Optional[float]:
        if value is not None and not math.isfinite(value):
            raise ValueError("Candidate numeric values must be finite.")
        return value

    @field_validator("nearest_route_coordinate")
    @classmethod
    def validate_nearest_route_coordinate(
        cls, coordinate: Tuple[float, float]
    ) -> Tuple[float, float]:
        longitude, latitude = coordinate
        if (
            not math.isfinite(longitude)
            or not math.isfinite(latitude)
            or not -180.0 <= longitude <= 180.0
            or not -90.0 <= latitude <= 90.0
        ):
            raise ValueError("Nearest route coordinate must be a valid [longitude, latitude] position.")
        return coordinate

    @field_validator("score_breakdown")
    @classmethod
    def validate_score_breakdown(
        cls, scores: Dict[str, Optional[float]]
    ) -> Dict[str, Optional[float]]:
        if any(
            score is not None
            and (not math.isfinite(score) or not 0.0 <= score <= 1.0)
            for score in scores.values()
        ):
            raise ValueError("Score breakdown values must be finite and in [0, 1].")
        return scores

    @field_validator("effective_weights")
    @classmethod
    def validate_effective_weights(cls, weights: Dict[str, float]) -> Dict[str, float]:
        if any(
            not math.isfinite(weight) or not 0.0 <= weight <= 1.0
            for weight in weights.values()
        ):
            raise ValueError("Effective weights must be finite and in [0, 1].")
        return weights


class RoutePoiRankingMetadata(BaseModel):
    method: Literal["weighted_route_suitability_v1"] = "weighted_route_suitability_v1"
    personalization_available: bool = False
    preference_signals: List[str] = Field(default_factory=list)
    weights: Dict[str, float] = Field(default_factory=dict)
    distance_measure: Literal["straight_line_to_route"] = "straight_line_to_route"
    skipped_invalid_candidate_count: int = Field(default=0, ge=0)

    @field_validator("weights")
    @classmethod
    def validate_weights(cls, weights: Dict[str, float]) -> Dict[str, float]:
        if any(
            not math.isfinite(weight) or not 0.0 <= weight <= 1.0
            for weight in weights.values()
        ):
            raise ValueError("Ranking weights must be finite and in [0, 1].")
        return weights


class RoutePoiDiscoveryResponse(BaseModel):
    candidates: List[RoutePoiCandidate]
    candidate_count: int = Field(..., ge=0)
    corridor_radius_meters: float = Field(..., ge=0.0, le=50_000.0)
    ranking: Optional[RoutePoiRankingMetadata] = None

    @field_validator("corridor_radius_meters")
    @classmethod
    def validate_finite_corridor_radius(cls, radius: float) -> float:
        if not math.isfinite(radius):
            raise ValueError("Corridor radius must be finite.")
        return radius

    @model_validator(mode="after")
    def validate_candidate_count(self) -> "RoutePoiDiscoveryResponse":
        if self.candidate_count != len(self.candidates):
            raise ValueError("Candidate count must match the candidates list.")
        return self
