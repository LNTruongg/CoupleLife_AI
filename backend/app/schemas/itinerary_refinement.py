from typing import List, Literal, Optional
from pydantic import BaseModel, ConfigDict, Field


class RefinementLocationPoint(BaseModel):
    model_config = ConfigDict(extra="forbid")

    name: str = Field(..., min_length=1)
    latitude: float = Field(..., ge=-90.0, le=90.0)
    longitude: float = Field(..., ge=-180.0, le=180.0)


class RefinementStopItem(BaseModel):
    model_config = ConfigDict(extra="forbid")

    stop_id: str
    name: str
    category: str = "general"
    latitude: float = Field(..., ge=-90.0, le=90.0)
    longitude: float = Field(..., ge=-180.0, le=180.0)
    visit_duration_minutes: int = Field(default=60, ge=5, le=480)
    estimated_cost_vnd: Optional[int] = Field(default=None, ge=0)
    price_status: str = "exact"
    opening_hours_raw: Optional[str] = None
    opening_hours_status: str = "open"
    order_index: int = 0


class RefinementCandidatePoi(BaseModel):
    model_config = ConfigDict(extra="forbid")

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
    model_config = ConfigDict(extra="forbid")

    total_travel_minutes: int = Field(default=0, ge=0)
    total_distance_meters: int = Field(default=0, ge=0)


class RefinementTimelineSummary(BaseModel):
    model_config = ConfigDict(extra="forbid")

    start_time: str = "18:00"
    total_visit_minutes: int = Field(default=0, ge=0)
    total_duration_minutes: int = Field(default=0, ge=0)
    available_duration_minutes: Optional[int] = Field(default=None, ge=0)
    time_constraint_status: str = "no_limit"


class RefinementBudgetSummary(BaseModel):
    model_config = ConfigDict(extra="forbid")

    total_estimated_cost_vnd: int = Field(default=0, ge=0)
    configured_budget_vnd: Optional[int] = Field(default=None, ge=0)
    budget_status: str = "no_budget"


class RefinementTripContext(BaseModel):
    model_config = ConfigDict(extra="forbid")

    plan_date: Optional[str] = None
    transportation_mode: Optional[str] = None
    preferences: List[str] = Field(default_factory=list)
    notes: Optional[str] = None


class ItineraryRefineRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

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
    model_config = ConfigDict(extra="ignore")

    action_type: Optional[str] = None
    vibe: List[str] = Field(default_factory=list)
    pace: str = "balanced"
    max_budget_vnd: Optional[int] = None
    max_duration_minutes: Optional[int] = None
    requested_categories: List[str] = Field(default_factory=list)
    special_preferences: List[str] = Field(default_factory=list)
    excluded_foods: List[str] = Field(default_factory=list)
    excluded_categories: List[str] = Field(default_factory=list)
    excluded_vibes: List[str] = Field(default_factory=list)


class RefinementAssessment(BaseModel):
    model_config = ConfigDict(extra="ignore")

    summary: str
    pace: str = "balanced"
    time_feasibility: str = "feasible"
    budget_feasibility: str = "within_budget"
    issues: List[str] = Field(default_factory=list)


class RefinementRecommendation(BaseModel):
    model_config = ConfigDict(extra="ignore")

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
    model_config = ConfigDict(extra="ignore")

    status: Literal["success", "unavailable", "error"]
    message: Optional[str] = None
    provider: str
    intent_analysis: RefinementIntentAnalysis
    itinerary_assessment: RefinementAssessment
    recommendations: List[RefinementRecommendation] = Field(default_factory=list)
    candidate_pois: List[RefinementCandidatePoi] = Field(default_factory=list)
