"""Spherical point-to-polyline distance calculations for GeoJSON routes."""

import math
from dataclasses import dataclass
from typing import Sequence


EARTH_RADIUS_METERS = 6_371_008.8
_EPSILON = 1e-12

Coordinate = tuple[float, float]
Vector3 = tuple[float, float, float]


@dataclass(frozen=True)
class RouteProximity:
    distance_meters: float
    nearest_coordinate: Coordinate
    segment_index: int


@dataclass(frozen=True)
class _RouteSegment:
    index: int
    start_vector: Vector3
    end_vector: Vector3
    normal: Vector3 | None
    angle_radians: float


def _read_coordinate(value: Sequence[float]) -> Coordinate:
    if isinstance(value, (str, bytes)):
        raise ValueError("Coordinates must be [longitude, latitude] pairs.")
    try:
        longitude, latitude = value
    except (TypeError, ValueError) as error:
        raise ValueError("Coordinates must be [longitude, latitude] pairs.") from error
    if isinstance(longitude, bool) or isinstance(latitude, bool):
        raise ValueError("Coordinates must be numeric.")
    try:
        longitude = float(longitude)
        latitude = float(latitude)
    except (TypeError, ValueError) as error:
        raise ValueError("Coordinates must be numeric.") from error
    if (
        not math.isfinite(longitude)
        or not math.isfinite(latitude)
        or not -180.0 <= longitude <= 180.0
        or not -90.0 <= latitude <= 90.0
    ):
        raise ValueError("Coordinates are outside valid longitude/latitude ranges.")
    return longitude, latitude


def _to_vector(coordinate: Coordinate) -> Vector3:
    longitude, latitude = map(math.radians, coordinate)
    cos_latitude = math.cos(latitude)
    return (
        cos_latitude * math.cos(longitude),
        cos_latitude * math.sin(longitude),
        math.sin(latitude),
    )


def _dot(left: Vector3, right: Vector3) -> float:
    return left[0] * right[0] + left[1] * right[1] + left[2] * right[2]


def _cross(left: Vector3, right: Vector3) -> Vector3:
    return (
        left[1] * right[2] - left[2] * right[1],
        left[2] * right[0] - left[0] * right[2],
        left[0] * right[1] - left[1] * right[0],
    )


def _norm(vector: Vector3) -> float:
    return math.sqrt(_dot(vector, vector))


def _angle(left: Vector3, right: Vector3) -> float:
    cross_length = _norm(_cross(left, right))
    dot_value = max(-1.0, min(1.0, _dot(left, right)))
    return math.atan2(cross_length, dot_value)


def _nearest_endpoint(point: Vector3, segment: _RouteSegment) -> Vector3:
    if _angle(point, segment.start_vector) <= _angle(point, segment.end_vector):
        return segment.start_vector
    return segment.end_vector


def _nearest_on_segment(point: Vector3, segment: _RouteSegment) -> Vector3:
    normal = segment.normal
    if normal is None:
        return _nearest_endpoint(point, segment)

    projection_length = _dot(point, normal)
    projected = (
        point[0] - projection_length * normal[0],
        point[1] - projection_length * normal[1],
        point[2] - projection_length * normal[2],
    )
    projected_length = _norm(projected)
    if projected_length <= _EPSILON:
        return _nearest_endpoint(point, segment)

    nearest = (
        projected[0] / projected_length,
        projected[1] / projected_length,
        projected[2] / projected_length,
    )
    if _dot(point, nearest) < 0:
        nearest = (-nearest[0], -nearest[1], -nearest[2])

    if (
        _angle(segment.start_vector, nearest)
        + _angle(nearest, segment.end_vector)
        <= segment.angle_radians + 1e-9
    ):
        return nearest
    return _nearest_endpoint(point, segment)


def _to_coordinate(vector: Vector3) -> Coordinate:
    longitude = math.degrees(math.atan2(vector[1], vector[0]))
    latitude = math.degrees(math.atan2(vector[2], math.hypot(vector[0], vector[1])))
    return longitude, latitude


class RouteCorridor:
    """Precomputes route segments and finds nearest spherical points for POIs."""

    def __init__(self, coordinates: Sequence[Sequence[float]]):
        points = tuple(_read_coordinate(point) for point in coordinates)
        if len(points) < 2:
            raise ValueError("A route LineString must contain at least two coordinates.")

        segments = []
        for index, (start, end) in enumerate(zip(points, points[1:])):
            start_vector = _to_vector(start)
            end_vector = _to_vector(end)
            normal_vector = _cross(start_vector, end_vector)
            normal_length = _norm(normal_vector)
            normal = None
            if normal_length > _EPSILON:
                normal = (
                    normal_vector[0] / normal_length,
                    normal_vector[1] / normal_length,
                    normal_vector[2] / normal_length,
                )
            segments.append(
                _RouteSegment(
                    index=index,
                    start_vector=start_vector,
                    end_vector=end_vector,
                    normal=normal,
                    angle_radians=_angle(start_vector, end_vector),
                )
            )
        self._segments = tuple(segments)

    def nearest_point(self, coordinate: Sequence[float]) -> RouteProximity:
        point = _to_vector(_read_coordinate(coordinate))
        best_distance = math.inf
        best_coordinate = None
        best_segment_index = -1

        for segment in self._segments:
            nearest = _nearest_on_segment(point, segment)
            distance = _angle(point, nearest) * EARTH_RADIUS_METERS
            if distance < best_distance:
                best_distance = distance
                best_coordinate = _to_coordinate(nearest)
                best_segment_index = segment.index

        if best_coordinate is None:
            raise RuntimeError("The route does not contain any segments.")
        return RouteProximity(
            distance_meters=best_distance,
            nearest_coordinate=best_coordinate,
            segment_index=best_segment_index,
        )
