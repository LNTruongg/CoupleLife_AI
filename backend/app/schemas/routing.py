import math
from typing import Literal, Tuple

from pydantic import BaseModel, ConfigDict, Field, field_validator


class RouteCoordinate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    latitude: float = Field(ge=-90.0, le=90.0)
    longitude: float = Field(ge=-180.0, le=180.0)

    @field_validator("latitude", "longitude", mode="before")
    @classmethod
    def reject_non_numeric_coordinates(cls, value: object) -> object:
        if isinstance(value, bool) or not isinstance(value, (int, float)):
            raise ValueError("Coordinates must be numeric.")
        return value

    @field_validator("latitude", "longitude")
    @classmethod
    def validate_finite_coordinates(cls, value: float) -> float:
        if not math.isfinite(value):
            raise ValueError("Coordinates must be finite.")
        return value


class RouteRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    origin: RouteCoordinate
    destination: RouteCoordinate


class GeoJSONLineString(BaseModel):
    model_config = ConfigDict(extra="forbid")

    type: Literal["LineString"]
    coordinates: list[Tuple[float, float]] = Field(min_length=2)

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

    @field_validator("coordinates")
    @classmethod
    def validate_positions(
        cls, positions: list[Tuple[float, float]]
    ) -> list[Tuple[float, float]]:
        for longitude, latitude in positions:
            if (
                not math.isfinite(longitude)
                or not math.isfinite(latitude)
                or not -180.0 <= longitude <= 180.0
                or not -90.0 <= latitude <= 90.0
            ):
                raise ValueError("GeoJSON positions must be valid [longitude, latitude].")
        return positions


class RoutingProviderMetadata(BaseModel):
    model_config = ConfigDict(extra="forbid")

    name: Literal["OSRM"]
    profile: Literal["driving"]


class RouteResponse(BaseModel):
    model_config = ConfigDict(extra="forbid")

    origin: RouteCoordinate
    destination: RouteCoordinate
    distance_meters: float = Field(ge=0.0)
    duration_seconds: float = Field(ge=0.0)
    geometry: GeoJSONLineString
    provider: RoutingProviderMetadata

    @field_validator("distance_meters", "duration_seconds")
    @classmethod
    def validate_finite_metrics(cls, value: float) -> float:
        if not math.isfinite(value):
            raise ValueError("Route metrics must be finite.")
        return value
