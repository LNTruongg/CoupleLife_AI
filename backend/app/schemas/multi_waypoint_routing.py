import math
import re
from typing import List, Literal, Optional, Tuple

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator


MAX_ROUTE_WAYPOINTS = 10
REQUEST_ID_PATTERN = re.compile(r"^[A-Za-z0-9._:-]+$")


class MultiWaypointCoordinate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    latitude: float = Field(ge=-90, le=90)
    longitude: float = Field(ge=-180, le=180)

    @field_validator("latitude", "longitude", mode="before")
    @classmethod
    def reject_boolean_coordinates(cls, value):
        if isinstance(value, bool) or not isinstance(value, (int, float)):
            raise ValueError("Coordinates must be numeric.")
        return value

    @field_validator("latitude", "longitude")
    @classmethod
    def reject_non_finite_coordinates(cls, value):
        if not math.isfinite(value):
            raise ValueError("Coordinates must be finite.")
        return value


class MultiWaypointRequestStop(BaseModel):
    model_config = ConfigDict(extra="forbid")

    waypoint_id: str = Field(min_length=1, max_length=4096)
    role: Literal["origin", "intermediate", "destination"]
    coordinate: MultiWaypointCoordinate

    @field_validator("waypoint_id")
    @classmethod
    def validate_waypoint_id(cls, value):
        if not value.strip() or value != value.strip():
            raise ValueError("Waypoint identity must be nonempty and trimmed.")
        return value


class MultiWaypointRouteRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    request_id: str = Field(min_length=1, max_length=128)
    waypoints: List[MultiWaypointRequestStop] = Field(
        min_length=2,
        max_length=MAX_ROUTE_WAYPOINTS,
    )

    @field_validator("request_id")
    @classmethod
    def validate_request_id(cls, value):
        if not REQUEST_ID_PATTERN.fullmatch(value):
            raise ValueError("Request identity is invalid.")
        return value

    @model_validator(mode="after")
    def validate_waypoint_sequence(self):
        if self.waypoints[0].role != "origin":
            raise ValueError("The first waypoint must be the origin.")
        if self.waypoints[-1].role != "destination":
            raise ValueError("The last waypoint must be the destination.")
        if any(stop.role != "intermediate" for stop in self.waypoints[1:-1]):
            raise ValueError("Intermediate waypoint roles are invalid.")
        identities = [stop.waypoint_id for stop in self.waypoints]
        if len(set(identities)) != len(identities):
            raise ValueError("Waypoint identities must be unique.")
        return self


class MultiWaypointGeoJSONLineString(BaseModel):
    model_config = ConfigDict(extra="forbid")

    type: Literal["LineString"]
    coordinates: List[Tuple[float, float]] = Field(min_length=2)

    @field_validator("coordinates", mode="before")
    @classmethod
    def reject_non_numeric_positions(cls, value):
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

    @field_validator("coordinates")
    @classmethod
    def validate_coordinates(cls, value):
        for longitude, latitude in value:
            if (
                not math.isfinite(longitude)
                or not math.isfinite(latitude)
                or not -180 <= longitude <= 180
                or not -90 <= latitude <= 90
            ):
                raise ValueError("Route geometry coordinates are invalid.")
        return value


class MultiWaypointProviderMetadata(BaseModel):
    model_config = ConfigDict(extra="forbid")

    name: Literal["OSRM"] = "OSRM"
    profile: Literal["driving"]


class MultiWaypointResultStop(BaseModel):
    model_config = ConfigDict(extra="forbid")

    waypoint_id: str = Field(min_length=1, max_length=4096)
    role: Literal["origin", "intermediate", "destination"]
    order: int = Field(ge=0, le=MAX_ROUTE_WAYPOINTS - 1)
    original_coordinate: MultiWaypointCoordinate
    snapped_coordinate: Optional[MultiWaypointCoordinate] = None
    snap_distance_meters: Optional[float] = Field(default=None, ge=0)

    @field_validator("snap_distance_meters")
    @classmethod
    def validate_snap_distance(cls, value):
        if value is not None and not math.isfinite(value):
            raise ValueError("Snapped distance must be finite.")
        return value

    @model_validator(mode="after")
    def validate_snapping_fields(self):
        if (self.snapped_coordinate is None) != (self.snap_distance_meters is None):
            raise ValueError("Snapped coordinate and distance must be provided together.")
        return self


class MultiWaypointRouteLeg(BaseModel):
    model_config = ConfigDict(extra="forbid")

    leg_index: int = Field(ge=0, le=MAX_ROUTE_WAYPOINTS - 2)
    origin_waypoint_id: str = Field(min_length=1, max_length=4096)
    destination_waypoint_id: str = Field(min_length=1, max_length=4096)
    distance_meters: float = Field(ge=0)
    duration_seconds: float = Field(ge=0)
    geometry: MultiWaypointGeoJSONLineString

    @field_validator("distance_meters", "duration_seconds")
    @classmethod
    def validate_finite_metrics(cls, value):
        if not math.isfinite(value):
            raise ValueError("Route metrics must be finite.")
        return value


class MultiWaypointRouteResponse(BaseModel):
    model_config = ConfigDict(extra="forbid")

    request_id: str = Field(min_length=1, max_length=128)
    status: Literal["success"] = "success"
    provider: MultiWaypointProviderMetadata = Field(
        default_factory=MultiWaypointProviderMetadata
    )
    geometry: MultiWaypointGeoJSONLineString
    distance_meters: float = Field(ge=0)
    duration_seconds: float = Field(ge=0)
    waypoints: List[MultiWaypointResultStop] = Field(
        min_length=2,
        max_length=MAX_ROUTE_WAYPOINTS,
    )
    legs: List[MultiWaypointRouteLeg] = Field(
        min_length=1,
        max_length=MAX_ROUTE_WAYPOINTS - 1,
    )

    @field_validator("request_id")
    @classmethod
    def validate_request_id(cls, value):
        if not REQUEST_ID_PATTERN.fullmatch(value):
            raise ValueError("Request identity is invalid.")
        return value

    @field_validator("distance_meters", "duration_seconds")
    @classmethod
    def validate_finite_metrics(cls, value):
        if not math.isfinite(value):
            raise ValueError("Route metrics must be finite.")
        return value

    @model_validator(mode="after")
    def validate_waypoints_and_legs(self):
        if len(self.legs) != len(self.waypoints) - 1:
            raise ValueError("Route leg count does not match waypoint count.")
        if [stop.order for stop in self.waypoints] != list(range(len(self.waypoints))):
            raise ValueError("Waypoint results must be in contiguous itinerary order.")
        waypoint_ids = [stop.waypoint_id for stop in self.waypoints]
        if len(set(waypoint_ids)) != len(waypoint_ids):
            raise ValueError("Waypoint identities must be unique.")
        if (
            self.waypoints[0].role != "origin"
            or self.waypoints[-1].role != "destination"
            or any(stop.role != "intermediate" for stop in self.waypoints[1:-1])
        ):
            raise ValueError("Waypoint roles are not in route order.")
        for index, leg in enumerate(self.legs):
            if (
                leg.leg_index != index
                or leg.origin_waypoint_id != waypoint_ids[index]
                or leg.destination_waypoint_id != waypoint_ids[index + 1]
            ):
                raise ValueError("Route legs are not in waypoint order.")
        leg_distance = sum(leg.distance_meters for leg in self.legs)
        leg_duration = sum(leg.duration_seconds for leg in self.legs)
        if not math.isclose(self.distance_meters, leg_distance, rel_tol=1e-6, abs_tol=0.1):
            raise ValueError("Total distance does not match route legs.")
        if not math.isclose(self.duration_seconds, leg_duration, rel_tol=1e-6, abs_tol=0.1):
            raise ValueError("Total duration does not match route legs.")
        return self
