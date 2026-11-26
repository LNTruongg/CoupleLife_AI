"""Pydantic Request & Response Schemas cho FastAPI AI Service.

Thiết kế tuân thủ nghiêm ngặt API Contract giữa Java Spring Boot và Python AI Engine.
Bổ sung validation chặt chẽ: giới hạn độ dài truy vấn, tọa độ, ngân sách.
"""
import math
from typing import Dict, List, Literal, Optional, Tuple
from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

import config as cfg


class PersonWeights(BaseModel):
    couple_score: Optional[float] = Field(None, ge=0.0, le=1.0, description="Trọng số điểm hẹn hò & món ăn")
    price_fit: Optional[float] = Field(None, ge=0.0, le=1.0, description="Trọng số độ vừa túi tiền")
    distance_km: Optional[float] = Field(None, ge=0.0, le=1.0, description="Trọng số khoảng cách địa lý")
    semantic_match: Optional[float] = Field(None, ge=0.0, le=1.0, description="Trọng số độ khớp câu hỏi")
    personality_fit: Optional[float] = Field(None, ge=0.0, le=1.0, description="Trọng số độ hợp tính cách")


class PersonInput(BaseModel):
    name: str = Field(..., min_length=1, max_length=100, description="Tên hoặc biệt danh của người dùng")
    district: Optional[str] = Field(None, max_length=100, description="Quận/Huyện hiện tại")
    latitude: Optional[float] = Field(None, ge=-90.0, le=90.0, description="Vĩ độ GPS")
    longitude: Optional[float] = Field(None, ge=-180.0, le=180.0, description="Kinh độ GPS")
    budget_max: Optional[float] = Field(None, ge=10_000, le=50_000_000, description="Ngân sách tối đa/người (VNĐ)")
    weights: Optional[PersonWeights] = Field(None, description="Trọng số tùy biến cho từng tiêu chí")


class RecommendRequest(BaseModel):
    query: str = Field(..., min_length=1, max_length=300, description="Câu truy vấn tìm kiếm tự nhiên của cặp đôi")
    person_a: PersonInput = Field(..., description="Thông tin và tiêu chí của người thứ nhất")
    person_b: PersonInput = Field(..., description="Thông tin và tiêu chí của người thứ hai")
    limit: int = Field(10, ge=1, le=50, description="Số lượng quán ăn tối đa trả về")
    use_llm: bool = Field(False, description="Có kích hoạt LLM (Ollama) để trích xuất và giải thích hay không")
    geo_aware: Optional[bool] = Field(None, description="Bật/tắt thử nghiệm Geo-Aware Candidate Pooling (mặc định lấy theo config)")
    ranking_v2: Optional[bool] = Field(None, description="Bật/tắt thử nghiệm Recommendation Strategy V2 (mặc định lấy theo config)")
    sandbox_v1: Optional[bool] = Field(None, description="Bật/tắt thử nghiệm Development Sandbox V1 Two-Tier Engine")

    @field_validator("query")
    @classmethod
    def validate_query_not_empty(cls, v: str) -> str:
        s = v.strip()
        if not s:
            raise ValueError("Truy vấn 'query' không được để trống hoặc chỉ chứa khoảng trắng.")
        return s


class QuerySummary(BaseModel):
    parsed_districts: List[str] = Field(default_factory=list, description="Danh sách quận nhận diện được từ query")
    shared_budget: Optional[float] = Field(None, description="Ngân sách chung của đôi (VNĐ/người)")
    fairness_score: Optional[float] = Field(None, description="Chỉ số cân bằng lợi ích giữa 2 người (0-1)")
    semantic_query: Optional[str] = Field(None, description="Câu truy vấn ngữ nghĩa sau khi tách lọc quận & tiền")


class RestaurantItem(BaseModel):
    rank: int = Field(..., ge=1, description="Thứ hạng gợi ý")
    restaurant_id: str = Field(..., description="Mã định danh duy nhất của quán ăn")
    name: str = Field(..., description="Tên quán ăn")
    district: Optional[str] = Field(None, description="Quận/Huyện")
    address: Optional[str] = Field(None, description="Địa chỉ chi tiết")
    latitude: Optional[float] = Field(None, description="Vĩ độ GPS")
    longitude: Optional[float] = Field(None, description="Kinh độ GPS")
    price_min: Optional[int] = Field(None, description="Mức giá tối thiểu (VNĐ)")
    price_max: Optional[int] = Field(None, description="Mức giá tối đa (VNĐ)")
    community_stars: Optional[float] = Field(None, description="Điểm sao cộng đồng quy đổi từ rating_mean / 2 (thang 1-5 sao)")
    review_count: int = Field(0, description="Tổng số lượt đánh giá thực tế từ cộng đồng")
    opening_hours: Optional[str] = Field(None, description="Khung giờ mở cửa hoạt động")
    category: Optional[str] = Field(None, description="Phân loại hình ẩm thực hoặc không gian")
    group_score: float = Field(..., description="Điểm số tổng hợp TOPSIS cho cặp đôi (0-1)")
    food_score: Optional[float] = Field(None, description="Điểm số chất lượng món ăn (0-1)")
    date_score: Optional[float] = Field(None, description="Điểm số không gian hẹn hò (0-1)")
    tradeoff_label: Optional[str] = Field(None, description="Nhãn đánh đổi nếu có (ví dụ: đúng yêu cầu, không gian hẹn hò chưa nổi bật)")
    explanation: Optional[str] = Field(None, description="Lời giải thích lý do gợi ý phù hợp cho cặp đôi")
    highlight_aspects: List[str] = Field(default_factory=list, description="Các khía cạnh nổi bật của quán")
    tier: Optional[str] = Field("tier_1_ranked", description="Tầng gợi ý: tier_1_ranked hoặc tier_2_discovery")
    data_status: Optional[str] = Field("ranking_ready", description="Trạng thái dữ liệu: ranking_ready hoặc discovery_ready")
    source_license: Optional[str] = Field("Proprietary", description="Giấy phép dữ liệu nguồn: Proprietary hoặc ODbL-1.0")
    price_status: Optional[str] = Field(None, description="Trạng thái giá minh bạch (ví dụ: 'Chưa có thông tin giá')")
    rating_status: Optional[str] = Field(None, description="Trạng thái đánh giá minh bạch (ví dụ: 'Chưa có đánh giá cộng đồng')")
    geo_dist_km: Optional[Dict[str, Optional[float]]] = Field(None, description="Chi tiết khoảng cách hình học Haversine (a, b, max_km, imbalance_km)")
    image_url: Optional[str] = Field(None, description="URL ảnh đại diện chính của quán trên Cloud Storage hoặc nguồn xác minh")
    image_attribution: Optional[str] = Field(None, description="Thông tin tác giả và bản quyền ảnh (CC-BY, ODbL, merchant)")


class RecommendResponseData(BaseModel):
    query_summary: QuerySummary
    items: List[RestaurantItem]
    debug_log: Optional[Dict] = Field(None, description="Thông tin chẩn đoán hiệu năng và log nội bộ")


class RecommendResponse(BaseModel):
    status: str = Field("success", description="Trạng thái phản hồi (success / error)")
    data: RecommendResponseData


class HealthResponse(BaseModel):
    status: str = Field("healthy", description="Tình trạng hoạt động của service")
    service: str = Field("couple-assistant-ai-engine", description="Tên microservice")
    model: str = Field(..., description="Tên embedding model đang hoạt động")
    dimension: int = Field(..., description="Kích thước vector embedding")
    index_loaded: bool = Field(..., description="Trạng thái nạp vector index")
    total_restaurants: int = Field(..., description="Tổng số quán ăn đã nạp trong bộ nhớ")
    version: str = Field("1.0.0", description="Phiên bản API")


class RouteCoordinate(BaseModel):
    latitude: float = Field(..., ge=-90.0, le=90.0)
    longitude: float = Field(..., ge=-180.0, le=180.0)

    @field_validator("latitude", "longitude")
    @classmethod
    def validate_finite_coordinate(cls, value: float) -> float:
        if not math.isfinite(value):
            raise ValueError("Coordinates must be finite numbers.")
        return value


class RouteRequest(BaseModel):
    origin: RouteCoordinate
    destination: RouteCoordinate


class GeoJSONLineString(BaseModel):
    """GeoJSON LineString; each position is [longitude, latitude]."""

    model_config = ConfigDict(extra="forbid")

    type: Literal["LineString"]
    coordinates: List[Tuple[float, float]] = Field(..., min_length=2)

    @field_validator("coordinates")
    @classmethod
    def validate_positions(cls, positions: List[Tuple[float, float]]) -> List[Tuple[float, float]]:
        for longitude, latitude in positions:
            if (
                not math.isfinite(longitude)
                or not math.isfinite(latitude)
                or not -180.0 <= longitude <= 180.0
                or not -90.0 <= latitude <= 90.0
            ):
                raise ValueError("GeoJSON positions must contain valid [longitude, latitude] coordinates.")
        return positions


class RoutingProviderMetadata(BaseModel):
    name: Literal["OSRM"] = "OSRM"
    profile: Literal["driving"] = "driving"


class RouteResponse(BaseModel):
    origin: RouteCoordinate
    destination: RouteCoordinate
    distance_meters: float = Field(..., ge=0.0)
    duration_seconds: float = Field(..., ge=0.0)
    geometry: GeoJSONLineString
    provider: RoutingProviderMetadata


MAX_ROUTE_WAYPOINTS = 10


class MultiWaypointGeoJSONLineString(GeoJSONLineString):
    @field_validator("coordinates", mode="before")
    @classmethod
    def reject_non_numeric_positions(cls, value: object) -> object:
        if not isinstance(value, list) or len(value) < 2:
            raise ValueError("GeoJSON LineString requires at least two positions.")
        for position in value:
            if (
                not isinstance(position, (list, tuple))
                or len(position) != 2
                or any(
                    isinstance(coordinate, bool)
                    or not isinstance(coordinate, (int, float))
                    for coordinate in position
                )
            ):
                raise ValueError("GeoJSON positions must contain numeric coordinates.")
        return value


class MultiWaypointCoordinate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    latitude: float = Field(..., ge=-90.0, le=90.0)
    longitude: float = Field(..., ge=-180.0, le=180.0)

    @field_validator("latitude", "longitude", mode="before")
    @classmethod
    def reject_non_numeric_coordinates(cls, value: object) -> object:
        if isinstance(value, bool) or not isinstance(value, (int, float)):
            raise ValueError("Coordinates must be numeric.")
        return value

    @field_validator("latitude", "longitude")
    @classmethod
    def validate_finite_coordinate(cls, value: float) -> float:
        if not math.isfinite(value):
            raise ValueError("Coordinates must be finite numbers.")
        return value


class MultiWaypointRequestStop(BaseModel):
    model_config = ConfigDict(extra="forbid")

    waypoint_id: str = Field(..., min_length=1, max_length=4096)
    role: Literal["origin", "intermediate", "destination"]
    coordinate: MultiWaypointCoordinate

    @field_validator("waypoint_id")
    @classmethod
    def validate_waypoint_id(cls, value: str) -> str:
        if not value.strip() or value != value.strip():
            raise ValueError("Waypoint identity must be nonempty and trimmed.")
        return value


class MultiWaypointRouteRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    request_id: str = Field(
        ...,
        min_length=1,
        max_length=128,
        pattern=r"^[A-Za-z0-9._:-]+$",
    )
    waypoints: List[MultiWaypointRequestStop] = Field(
        ...,
        min_length=2,
        max_length=MAX_ROUTE_WAYPOINTS,
    )

    @model_validator(mode="after")
    def validate_waypoint_sequence(self) -> "MultiWaypointRouteRequest":
        if self.waypoints[0].role != "origin":
            raise ValueError("The first waypoint must be the origin.")
        if self.waypoints[-1].role != "destination":
            raise ValueError("The last waypoint must be the destination.")
        if any(stop.role != "intermediate" for stop in self.waypoints[1:-1]):
            raise ValueError("Only intermediate stops may appear between the endpoints.")

        identities = [stop.waypoint_id for stop in self.waypoints]
        if len(identities) != len(set(identities)):
            raise ValueError("Waypoint identities must be unique.")
        return self


class MultiWaypointProviderMetadata(BaseModel):
    model_config = ConfigDict(extra="forbid")

    name: Literal["OSRM"] = "OSRM"
    profile: Literal["driving"] = "driving"


class MultiWaypointResultStop(BaseModel):
    model_config = ConfigDict(extra="forbid")

    waypoint_id: str = Field(..., min_length=1, max_length=4096)
    role: Literal["origin", "intermediate", "destination"]
    order: int = Field(..., ge=0, le=MAX_ROUTE_WAYPOINTS - 1)
    original_coordinate: MultiWaypointCoordinate
    snapped_coordinate: Optional[MultiWaypointCoordinate] = None
    snap_distance_meters: Optional[float] = Field(default=None, ge=0.0)

    @field_validator("snap_distance_meters")
    @classmethod
    def validate_finite_snap_distance(cls, value: Optional[float]) -> Optional[float]:
        if value is not None and not math.isfinite(value):
            raise ValueError("Snap distance must be finite.")
        return value

    @model_validator(mode="after")
    def validate_snap_pair(self) -> "MultiWaypointResultStop":
        if (self.snapped_coordinate is None) != (self.snap_distance_meters is None):
            raise ValueError("Snapped coordinates and snap distance must be provided together.")
        return self


class MultiWaypointRouteLeg(BaseModel):
    model_config = ConfigDict(extra="forbid")

    leg_index: int = Field(..., ge=0, le=MAX_ROUTE_WAYPOINTS - 2)
    origin_waypoint_id: str = Field(..., min_length=1, max_length=4096)
    destination_waypoint_id: str = Field(..., min_length=1, max_length=4096)
    geometry: MultiWaypointGeoJSONLineString
    distance_meters: float = Field(..., ge=0.0)
    duration_seconds: float = Field(..., ge=0.0)

    @field_validator("distance_meters", "duration_seconds")
    @classmethod
    def validate_finite_metrics(cls, value: float) -> float:
        if not math.isfinite(value):
            raise ValueError("Route leg metrics must be finite.")
        return value


class MultiWaypointRouteResponse(BaseModel):
    model_config = ConfigDict(extra="forbid")

    request_id: str = Field(..., min_length=1, max_length=128)
    status: Literal["success"] = "success"
    provider: MultiWaypointProviderMetadata = Field(
        default_factory=MultiWaypointProviderMetadata
    )
    geometry: MultiWaypointGeoJSONLineString
    distance_meters: float = Field(..., ge=0.0)
    duration_seconds: float = Field(..., ge=0.0)
    waypoints: List[MultiWaypointResultStop] = Field(
        ...,
        min_length=2,
        max_length=MAX_ROUTE_WAYPOINTS,
    )
    legs: List[MultiWaypointRouteLeg] = Field(
        ...,
        min_length=1,
        max_length=MAX_ROUTE_WAYPOINTS - 1,
    )

    @field_validator("distance_meters", "duration_seconds")
    @classmethod
    def validate_finite_metrics(cls, value: float) -> float:
        if not math.isfinite(value):
            raise ValueError("Route metrics must be finite.")
        return value

    @model_validator(mode="after")
    def validate_response_sequence(self) -> "MultiWaypointRouteResponse":
        if len(self.legs) != len(self.waypoints) - 1:
            raise ValueError("Route leg count must match the waypoint sequence.")

        if [stop.order for stop in self.waypoints] != list(range(len(self.waypoints))):
            raise ValueError("Waypoint results must be in contiguous itinerary order.")
        if self.waypoints[0].role != "origin" or self.waypoints[-1].role != "destination":
            raise ValueError("Waypoint results must begin at origin and end at destination.")
        if any(stop.role != "intermediate" for stop in self.waypoints[1:-1]):
            raise ValueError("Only intermediate waypoints may appear between endpoints.")
        if len({stop.waypoint_id for stop in self.waypoints}) != len(self.waypoints):
            raise ValueError("Waypoint result identities must be unique.")

        for index, leg in enumerate(self.legs):
            if (
                leg.leg_index != index
                or leg.origin_waypoint_id != self.waypoints[index].waypoint_id
                or leg.destination_waypoint_id != self.waypoints[index + 1].waypoint_id
            ):
                raise ValueError("Route legs must connect consecutive waypoints in order.")
        total_leg_distance = sum(leg.distance_meters for leg in self.legs)
        total_leg_duration = sum(leg.duration_seconds for leg in self.legs)
        if not math.isclose(
            self.distance_meters,
            total_leg_distance,
            rel_tol=1e-6,
            abs_tol=0.1,
        ) or not math.isclose(
            self.duration_seconds,
            total_leg_duration,
            rel_tol=1e-6,
            abs_tol=0.1,
        ):
            raise ValueError("Overall route metrics must match the per-leg metrics.")
        return self


class RoutePoiCandidate(BaseModel):
    poi_id: Optional[str] = Field(None, description="Mã địa điểm trong dữ liệu hiện có")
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
    couple_score: Optional[float] = Field(None, ge=0.0, le=1.0)
    opening_hours: Optional[str] = None
    distance_to_route_meters: float = Field(
        ...,
        ge=0.0,
        description="Straight-line geographic distance to the route, not a road detour.",
    )
    nearest_route_coordinate: Tuple[float, float] = Field(
        ...,
        description="Nearest route coordinate in GeoJSON order: [longitude, latitude].",
    )
    nearest_segment_index: int = Field(..., ge=0, description="Zero-based route segment index.")
    rank: Optional[int] = Field(None, ge=1, description="One-based position in the ranked suggestions.")
    ranking_score: Optional[float] = Field(
        None, ge=0.0, le=1.0, description="Weighted route-suitability score in [0, 1]."
    )
    score_breakdown: Dict[str, Optional[float]] = Field(
        default_factory=dict,
        description="Normalized signal values in [0, 1]; null means a signal is unavailable.",
    )
    effective_weights: Dict[str, float] = Field(
        default_factory=dict,
        description="Per-candidate normalized weights used to calculate ranking_score.",
    )
    quality_source: Optional[Literal["bayesian_rating", "couple_score", "neutral_prior"]] = None
    route_progress: Optional[float] = Field(
        None, ge=0.0, le=1.0, description="Normalized position along the route from A (0) to B (1)."
    )
    reason_tags: List[str] = Field(
        default_factory=list,
        description="Explanations backed by the candidate's computed ranking signals.",
    )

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


class RoutePoiDiscoveryRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    geometry: GeoJSONLineString
    corridor_radius_meters: float = Field(
        default_factory=lambda: float(getattr(cfg, "DEFAULT_ROUTE_CORRIDOR_RADIUS_METERS", 1500.0)),
        ge=0.0,
        le=50_000.0,
        description="Corridor search radius in meters around the route geometry (default: 1500.0m).",
    )
    categories: Optional[List[str]] = Field(
        default=None,
        description="Optional category filters; matching is case- and accent-insensitive.",
    )
    preferred_categories: Optional[List[str]] = Field(
        default=None,
        description="Optional soft ranking preferences; unlike categories, these do not filter candidates.",
    )
    preference_query: Optional[str] = Field(
        default=None,
        max_length=300,
        description="Optional natural-language preference query scored with the existing local semantic index.",
    )
    limit: Optional[int] = Field(
        default=None,
        ge=1,
        le=500,
        description="Optional maximum number of POIs to return.",
    )

    @field_validator("corridor_radius_meters")
    @classmethod
    def validate_finite_corridor_radius(cls, value: float) -> float:
        if not math.isfinite(value):
            raise ValueError("Corridor radius must be a finite number.")
        return value

    @field_validator("categories")
    @classmethod
    def normalize_categories(cls, values: Optional[List[str]]) -> Optional[List[str]]:
        if values is None:
            return None
        cleaned = list(dict.fromkeys(value.strip() for value in values if value.strip()))
        return cleaned or None

    @field_validator("preferred_categories")
    @classmethod
    def normalize_preferred_categories(cls, values: Optional[List[str]]) -> Optional[List[str]]:
        if values is None:
            return None
        cleaned = list(dict.fromkeys(value.strip() for value in values if value.strip()))
        return cleaned or None

    @field_validator("preference_query")
    @classmethod
    def normalize_preference_query(cls, value: Optional[str]) -> Optional[str]:
        if value is None:
            return None
        cleaned = value.strip()
        return cleaned or None

class RoutePoiDiscoveryResponse(BaseModel):
    candidates: List[RoutePoiCandidate]
    candidate_count: int = Field(..., ge=0)
    corridor_radius_meters: float = Field(..., ge=0.0, le=50_000.0)
    ranking: Optional[RoutePoiRankingMetadata] = None

    @model_validator(mode="after")
    def validate_candidate_count(self) -> "RoutePoiDiscoveryResponse":
        if self.candidate_count != len(self.candidates):
            raise ValueError("Candidate count must match the candidates list.")
        return self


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


# ================= Phase 1B: Itinerary Schemas (Refined) =================

class ItineraryRequest(BaseModel):
    fixed_restaurant_id: str = Field(..., description="Mã quán chính do người dùng chọn cố định")
    num_stops: int = Field(default=3, ge=2, le=3, description="Số lượng chặng mong muốn (2 hoặc 3)")
    date: Optional[str] = Field(default=None, description="Ngày hẹn hò (YYYY-MM-DD)")
    start_time: Optional[str] = Field(default="18:00", description="Giờ bắt đầu hẹn hò dự kiến (HH:mm)")
    total_budget_couple: Optional[int] = Field(default=None, gt=0, description="Tổng ngân sách tối đa cho cặp đôi (VNĐ)")
    exclude_ids: Optional[List[str]] = Field(default_factory=list, description="Danh sách ID quán cần loại trừ khi gợi ý lại (regenerate)")
    target_vibes: Optional[List[str]] = Field(default_factory=list, description="Các khía cạnh hoặc vibe mong muốn bổ sung (lãng mạn, view đẹp, yên tĩnh...)")
    query: Optional[str] = Field(default=None, description="Ngữ cảnh tìm kiếm ban đầu của cặp đôi")
    person_a: Optional[PersonInput] = Field(default=None, description="Thông tin tiêu chí Bạn A")
    person_b: Optional[PersonInput] = Field(default=None, description="Thông tin tiêu chí Bạn B")
    sandbox_v1: Optional[bool] = Field(default=False, description="Cờ kích hoạt chế độ Sandbox V1 (chỉ hiệu lực trong môi trường dev/staging)")


class ItineraryStop(BaseModel):
    stop_order: int = Field(..., ge=1, le=3, description="Thứ tự chặng (1, 2, 3)")
    stop_role: str = Field(..., description="Vai trò chặng trong buổi hẹn: MAIN_MEAL | COFFEE_CHAT | CHILL_BAR | LIGHT_DESSERT | STREET_FOOD")
    role_title: str = Field(..., description="Tiêu đề trải nghiệm tiếng Việt (ví dụ: Bữa tối ẩm thực, Cà phê & Trò chuyện)")
    stop_type: str = Field(..., description="Alias giữ tương thích ngược: DINING | COFFEE_DESSERT | CHILL_BAR")
    is_fixed: bool = Field(..., description="True nếu đây là quán chính người dùng chọn cố định")
    restaurant_id: str = Field(..., description="Mã định danh quán")
    name: str = Field(..., description="Tên địa điểm")
    district: str = Field(..., description="Quận/Huyện")
    address: Optional[str] = Field(default=None, description="Địa chỉ chi tiết")
    latitude: Optional[float] = Field(default=None, description="Vĩ độ GPS")
    longitude: Optional[float] = Field(default=None, description="Kinh độ GPS")
    place_category: Optional[str] = Field(default=None, description="Loại hình thực tế từ dataset (Nhà hàng, Café/Dessert, Quán ăn, Bar/Pub...)")
    category: Optional[str] = Field(default=None, description="Alias giữ tương thích ngược")
    community_stars: Optional[float] = Field(default=None, description="Điểm sao cộng đồng quy đổi (thang 1-5, null nếu thiếu)")
    review_count: int = Field(default=0, ge=0, description="Số lượt đánh giá thực tế")
    price_min: Optional[int] = Field(default=None, description="Giá thấp nhất tham khảo (VNĐ/người)")
    price_max: Optional[int] = Field(default=None, description="Giá cao nhất tham khảo (VNĐ/người)")
    price_unit: str = Field(default="VND/người", description="Đơn vị giá tham khảo")
    cost_couple_min: Optional[int] = Field(default=None, description="Chi phí tối thiểu cho 2 người (VNĐ)")
    cost_couple_max: Optional[int] = Field(default=None, description="Chi phí tối đa cho 2 người (VNĐ)")
    cost_couple_estimated: Optional[int] = Field(default=None, description="Chi phí ước tính trung bình cho 2 người (VNĐ)")
    estimated_cost_per_person: Optional[int] = Field(default=None, description="Alias giữ tương thích ngược")
    estimated_cost_couple: Optional[int] = Field(default=None, description="Alias giữ tương thích ngược")
    is_price_available: bool = Field(default=True, description="True nếu có dữ liệu giá từ dataset")
    is_cost_certain: bool = Field(default=True, description="Alias giữ tương thích ngược")
    scheduled_start_time: str = Field(..., description="Giờ hẹn bắt đầu dự kiến (HH:mm)")
    scheduled_end_time: str = Field(..., description="Giờ hẹn kết thúc dự kiến (HH:mm)")
    opening_hours_reference: Optional[str] = Field(default=None, description="Giờ mở cửa tham khảo từ dữ liệu (không khẳng định trạng thái thực tế)")
    opening_hours: Optional[str] = Field(default=None, description="Alias giữ tương thích ngược")
    hours_compatibility: str = Field(..., description="Độ tương thích giờ hẹn với giờ tham khảo: COMPATIBLE | POTENTIAL_CONFLICT | UNKNOWN_OR_UNPARSED")
    is_hours_verified: bool = Field(default=False, description="Alias giữ tương thích ngược")
    hours_notes: str = Field(..., description="Ghi chú chi tiết về giờ mở cửa tham khảo và khuyến cáo liên hệ quán")
    opening_hours_note: str = Field(..., description="Alias giữ tương thích ngược")
    travel_buffer_minutes: int = Field(default=15, description="Thời gian đệm di chuyển ước tính tham khảo (phút)")
    haversine_distance_from_previous_km: Optional[float] = Field(default=None, description="Khoảng cách đường chim bay từ chặng trước (km)")
    google_maps_place_url: str = Field(..., description="Liên kết Google Maps tìm kiếm/chỉ đường tới địa điểm")
    image_url: Optional[str] = Field(default=None, description="URL ảnh đại diện chính của địa điểm")
    image_attribution: Optional[str] = Field(default=None, description="Thông tin tác giả và bản quyền ảnh")


class ItineraryResponseData(BaseModel):
    itinerary_id: str = Field(..., description="Mã định danh lịch trình")
    date: Optional[str] = Field(default=None, description="Ngày hẹn hò")
    start_time: str = Field(..., description="Giờ bắt đầu")
    total_stops: int = Field(..., description="Số chặng thực tế trong lịch trình (2 hoặc 3)")
    requested_stops: int = Field(default=3, description="Số chặng người dùng mong muốn ban đầu")
    stops: List[ItineraryStop] = Field(..., description="Danh sách các chặng theo đúng thứ tự hành trình")
    total_cost_couple_min: Optional[int] = Field(default=None, description="Tổng chi phí tối thiểu cho 2 người (VNĐ)")
    total_cost_couple_max: Optional[int] = Field(default=None, description="Tổng chi phí tối đa cho 2 người (VNĐ)")
    total_cost_couple_estimated: Optional[int] = Field(default=None, description="Tổng chi phí ước tính cho 2 người (VNĐ)")
    cost_status: str = Field(..., description="Trạng thái chi phí: VERIFIED_WITHIN_BUDGET | BUDGET_EXCEEDED | PARTIAL_PRICE_DATA | UNCERTAIN")
    cost_notes: str = Field(..., description="Ghi chú minh bạch về cơ sở tính toán chi phí cho cặp đôi và độ tin cậy")
    total_haversine_distance_km: Optional[float] = Field(default=None, description="Tổng khoảng cách đường chim bay giữa các chặng")
    distance_notes: str = Field(..., description="Phân biệt khoảng cách Haversine đường chim bay với đường bộ thực tế")
    travel_buffer_note: str = Field(
        default="Thời gian đệm 15 phút giữa các chặng chỉ mang tính chất tham khảo cho việc di chuyển trong nội thành; thời gian thực tế phụ thuộc tình hình giao thông.",
        description="Khuyến cáo về thời gian đệm di chuyển"
    )
    google_maps_full_route_url: str = Field(..., description="Liên kết Google Maps chỉ đường toàn bộ lộ trình đa chặng")
    google_maps_disclaimer: str = Field(..., description="Khuyến cáo về tính năng mở ứng dụng bản đồ trên thiết bị")
    status: str = Field(..., description="Trạng thái sinh lịch trình: SUCCESS | OPTIMIZED_2_STOPS | PARTIAL_STOPS")
    message: str = Field(..., description="Thông báo giải thích rõ ràng lý do số lượng chặng và tính phù hợp")
    couple_personalization_notes: Optional[str] = Field(default=None, description="Ghi chú về việc bảo toàn sở thích và dung hòa tiêu chí của cặp đôi")


class ItineraryResponse(BaseModel):
    status: str = Field(default="success", description="Trạng thái phản hồi (success / error)")
    data: ItineraryResponseData


# ================= Route-Based Itinerary Refinement Schemas =================

class RefinementLocationPoint(BaseModel):
    name: str = Field(..., min_length=1)
    latitude: float = Field(..., ge=-90.0, le=90.0)
    longitude: float = Field(..., ge=-180.0, le=180.0)


class RefinementStopItem(BaseModel):
    stop_id: str
    name: str
    category: str = "general"
    latitude: float = Field(..., ge=-90.0, le=90.0)
    longitude: float = Field(..., ge=-180.0, le=180.0)
    visit_duration_minutes: int = Field(default=60, ge=5, le=480)
    estimated_cost_vnd: Optional[int] = Field(default=None, ge=0)
    price_status: str = "exact"  # exact | range | unknown
    opening_hours_raw: Optional[str] = None
    opening_hours_status: str = "open"  # open | closed | unknown
    order_index: int = 0


class RefinementCandidatePoi(BaseModel):
    poi_id: str
    name: str
    category: str = "general"
    latitude: float = Field(..., ge=-90.0, le=90.0)
    longitude: float = Field(..., ge=-180.0, le=180.0)
    rating: Optional[float] = None
    review_count: Optional[int] = None
    price_min: Optional[float] = None
    price_max: Optional[float] = None
    route_proximity_meters: Optional[float] = None
    route_progress: Optional[float] = None
    opening_hours: Optional[str] = None
    address: Optional[str] = None
    district: Optional[str] = None


class RefinementRouteSummary(BaseModel):
    total_travel_minutes: int = Field(default=0, ge=0)
    total_distance_meters: int = Field(default=0, ge=0)


class RefinementTimelineSummary(BaseModel):
    start_time: str = "18:00"
    total_visit_minutes: int = Field(default=0, ge=0)
    total_duration_minutes: int = Field(default=0, ge=0)
    available_duration_minutes: Optional[int] = Field(default=None, ge=0)
    time_constraint_status: str = "no_limit"  # within_time | exceeded_time | no_limit


class RefinementBudgetSummary(BaseModel):
    total_estimated_cost_vnd: int = Field(default=0, ge=0)
    configured_budget_vnd: Optional[int] = Field(default=None, ge=0)
    budget_status: str = "no_budget"  # within_budget | over_budget | unknown | no_budget


class RefinementTripContext(BaseModel):
    plan_date: Optional[str] = None
    transportation_mode: Optional[str] = None
    preferences: List[str] = Field(default_factory=list)
    notes: Optional[str] = None


class ItineraryRefineRequest(BaseModel):
    user_query: str = Field(..., min_length=1, max_length=1000)
    origin: RefinementLocationPoint
    destination: RefinementLocationPoint
    current_stops: List[RefinementStopItem] = Field(default_factory=list)
    candidate_pois: List[RefinementCandidatePoi] = Field(default_factory=list)
    route_summary: Optional[RefinementRouteSummary] = None
    timeline_summary: Optional[RefinementTimelineSummary] = None
    budget_summary: Optional[RefinementBudgetSummary] = None
    trip_context: Optional[RefinementTripContext] = None


class RefinementIntentAnalysis(BaseModel):
    action_type: Optional[str] = None  # add_stop | remove_stop | replace_stop | adjust_duration | reorder_stops | adjust_budget
    vibe: List[str] = Field(default_factory=list)
    pace: str = "balanced"  # relaxed | balanced | fast
    max_budget_vnd: Optional[int] = None
    max_duration_minutes: Optional[int] = None
    requested_categories: List[str] = Field(default_factory=list)
    special_preferences: List[str] = Field(default_factory=list)
    excluded_foods: List[str] = Field(default_factory=list)
    excluded_categories: List[str] = Field(default_factory=list)
    excluded_vibes: List[str] = Field(default_factory=list)


class RefinementAssessment(BaseModel):
    summary: str
    pace: str = "balanced"  # relaxed | balanced | busy
    time_feasibility: str = "feasible"  # feasible | tight | infeasible | unknown
    budget_feasibility: str = "within_budget"  # within_budget | over_budget | unknown
    issues: List[str] = Field(default_factory=list)


class RefinementRecommendation(BaseModel):
    id: str
    type: Literal["add_stop", "remove_stop", "replace_stop", "adjust_duration", "reorder_stops", "general_advice"]
    target_stop_id: Optional[str] = None
    target_stop_name: Optional[str] = None
    replacement_poi_id: Optional[str] = None
    replacement_poi_name: Optional[str] = None
    replacement_poi: Optional[RefinementCandidatePoi] = None
    proposed_duration_minutes: Optional[int] = None
    reason: str
    benefit: str
    trade_off: Optional[str] = None
    requires_user_approval: bool = True


class ItineraryRefineResponse(BaseModel):
    status: Literal["success", "unavailable", "error"]
    message: Optional[str] = None
    provider: str
    intent_analysis: RefinementIntentAnalysis
    itinerary_assessment: RefinementAssessment
    recommendations: List[RefinementRecommendation] = Field(default_factory=list)
    candidate_pois: List[RefinementCandidatePoi] = Field(default_factory=list)

