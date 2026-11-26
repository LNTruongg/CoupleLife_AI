"""OSRM road routing adapter. Geometry is returned as GeoJSON [longitude, latitude]."""
import json
import http.client
import math
import socket
import urllib.error
import urllib.request
from urllib.parse import urlsplit
from typing import Any, List, Tuple

from pydantic import ValidationError

import config as cfg
from schemas import (
    GeoJSONLineString,
    MultiWaypointCoordinate,
    MultiWaypointGeoJSONLineString,
    MultiWaypointRouteLeg,
    MultiWaypointRouteRequest,
    MultiWaypointRouteResponse,
    MultiWaypointResultStop,
    RouteRequest,
    RouteResponse,
    RoutingProviderMetadata,
)


MAX_PROVIDER_RESPONSE_BYTES = 8 * 1024 * 1024
MAX_MULTI_WAYPOINT_TIMEOUT_SECONDS = 30.0
EARTH_MEAN_RADIUS_METERS = 6_371_008.8


class RoutingError(Exception):
    """Base exception for routing provider failures."""


class NoRouteFoundError(RoutingError):
    """Raised when the provider cannot find a route between the endpoints."""


class RoutingTimeoutError(RoutingError):
    """Raised when the provider does not respond within the configured timeout."""


class InvalidWaypointError(RoutingError):
    """Raised when the provider cannot snap one or more requested waypoints."""


class RoutingProviderError(RoutingError):
    """Raised for provider HTTP, transport, or response-format failures."""


def _route_url(request: RouteRequest) -> str:
    origin = request.origin
    destination = request.destination
    coordinates = (
        f"{origin.longitude:.8f},{origin.latitude:.8f};"
        f"{destination.longitude:.8f},{destination.latitude:.8f}"
    )
    return (
        f"{cfg.ROUTING_PROVIDER_URL}/route/v1/driving/{coordinates}"
        "?overview=full&geometries=geojson&steps=false"
    )


def _number(value: Any) -> bool:
    return isinstance(value, (int, float)) and not isinstance(value, bool) and math.isfinite(value)


def calculate_route(request: RouteRequest) -> RouteResponse:
    """Return an OSRM road route; never substitute straight-line distance."""
    provider_request = urllib.request.Request(
        _route_url(request),
        headers={"Accept": "application/json"},
    )

    try:
        with urllib.request.urlopen(provider_request, timeout=cfg.ROUTING_TIMEOUT_SECONDS) as response:
            payload = json.loads(response.read().decode("utf-8"))
    except urllib.error.HTTPError as error:
        raise RoutingProviderError(f"Routing provider returned HTTP {error.code}.") from error
    except (TimeoutError, socket.timeout) as error:
        raise RoutingTimeoutError("Routing provider request timed out.") from error
    except urllib.error.URLError as error:
        if isinstance(error.reason, (TimeoutError, socket.timeout)):
            raise RoutingTimeoutError("Routing provider request timed out.") from error
        raise RoutingProviderError("Could not connect to the routing provider.") from error
    except (UnicodeDecodeError, json.JSONDecodeError) as error:
        raise RoutingProviderError("Routing provider returned invalid JSON.") from error
    except http.client.HTTPException as error:
        raise RoutingProviderError("Routing provider returned an incomplete HTTP response.") from error
    except OSError as error:
        raise RoutingProviderError("Could not read the routing provider response.") from error

    if not isinstance(payload, dict):
        raise RoutingProviderError("Routing provider returned an invalid response.")

    if payload.get("code") == "NoRoute":
        raise NoRouteFoundError("No road route was found for the supplied coordinates.")
    if payload.get("code") != "Ok":
        raise RoutingProviderError("Routing provider reported a route error.")

    routes = payload.get("routes")
    if not isinstance(routes, list):
        raise RoutingProviderError("Routing provider returned a malformed route list.")
    if not routes:
        raise NoRouteFoundError("No road route was found for the supplied coordinates.")

    route = routes[0]
    if not isinstance(route, dict):
        raise RoutingProviderError("Routing provider returned a malformed route.")

    distance = route.get("distance")
    duration = route.get("duration")
    if not _number(distance) or distance < 0 or not _number(duration) or duration < 0:
        raise RoutingProviderError("Routing provider returned invalid distance or duration.")

    try:
        geometry = GeoJSONLineString.model_validate(route.get("geometry"))
        return RouteResponse(
            origin=request.origin,
            destination=request.destination,
            distance_meters=distance,
            duration_seconds=duration,
            geometry=geometry,
            provider=RoutingProviderMetadata(),
        )
    except ValidationError as error:
        raise RoutingProviderError("Routing provider returned malformed route geometry.") from error


class _NoRedirectHandler(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None


def _multi_waypoint_url(request: MultiWaypointRouteRequest) -> str:
    base_url = cfg.ROUTING_PROVIDER_URL
    try:
        parsed = urlsplit(base_url)
        port = parsed.port
    except (TypeError, ValueError) as error:
        raise RoutingProviderError("Routing provider configuration is invalid.") from error

    if (
        not isinstance(base_url, str)
        or parsed.scheme not in {"http", "https"}
        or not parsed.hostname
        or any(character.isspace() for character in parsed.hostname)
        or parsed.username is not None
        or parsed.password is not None
        or parsed.query
        or parsed.fragment
        or (port is not None and not 1 <= port <= 65535)
    ):
        raise RoutingProviderError("Routing provider configuration is invalid.")

    coordinates = ";".join(
        f"{stop.coordinate.longitude:.8f},{stop.coordinate.latitude:.8f}"
        for stop in request.waypoints
    )
    return (
        f"{base_url.rstrip('/')}/route/v1/driving/{coordinates}"
        "?overview=full&geometries=geojson&steps=true&alternatives=false"
    )


def _open_multi_waypoint_provider_request(
    provider_request: urllib.request.Request,
):
    timeout = cfg.ROUTING_TIMEOUT_SECONDS
    if (
        isinstance(timeout, bool)
        or not isinstance(timeout, (int, float))
        or not math.isfinite(timeout)
        or not 0 < timeout <= MAX_MULTI_WAYPOINT_TIMEOUT_SECONDS
    ):
        raise RoutingProviderError("Routing timeout configuration is invalid.")
    opener = urllib.request.build_opener(
        urllib.request.ProxyHandler({}),
        _NoRedirectHandler(),
    )
    return opener.open(provider_request, timeout=timeout)


def _is_finite_provider_number(value: Any) -> bool:
    if isinstance(value, bool) or not isinstance(value, (int, float)):
        return False
    try:
        return math.isfinite(value)
    except OverflowError:
        return False


def _provider_coordinate(value: Any) -> MultiWaypointCoordinate:
    if (
        not isinstance(value, (list, tuple))
        or len(value) != 2
        or not _is_finite_provider_number(value[0])
        or not _is_finite_provider_number(value[1])
    ):
        raise RoutingProviderError("Routing provider returned an invalid snapped waypoint.")
    try:
        return MultiWaypointCoordinate(latitude=value[1], longitude=value[0])
    except ValidationError as error:
        raise RoutingProviderError(
            "Routing provider returned an invalid snapped waypoint."
        ) from error


def _snap_distance_meters(
    original: MultiWaypointCoordinate,
    snapped: MultiWaypointCoordinate,
) -> float:
    latitude_delta = math.radians(snapped.latitude - original.latitude)
    longitude_delta = math.radians(snapped.longitude - original.longitude)
    original_latitude = math.radians(original.latitude)
    snapped_latitude = math.radians(snapped.latitude)
    haversine = (
        math.sin(latitude_delta / 2) ** 2
        + math.cos(original_latitude)
        * math.cos(snapped_latitude)
        * math.sin(longitude_delta / 2) ** 2
    )
    central_angle = 2 * math.atan2(
        math.sqrt(min(1.0, haversine)),
        math.sqrt(max(0.0, 1.0 - haversine)),
    )
    return EARTH_MEAN_RADIUS_METERS * central_angle


def _leg_geometry_from_steps(steps: Any) -> MultiWaypointGeoJSONLineString:
    if not isinstance(steps, list) or not steps:
        raise RoutingProviderError("Routing provider returned a leg without step geometry.")

    coordinates: List[Tuple[float, float]] = []
    try:
        for step in steps:
            if not isinstance(step, dict):
                raise RoutingProviderError("Routing provider returned a malformed route step.")
            geometry = MultiWaypointGeoJSONLineString.model_validate(
                step.get("geometry")
            )
            step_coordinates = list(geometry.coordinates)
            if coordinates:
                if coordinates[-1] != step_coordinates[0]:
                    raise RoutingProviderError(
                        "Routing provider returned discontinuous route step geometry."
                    )
                coordinates.extend(step_coordinates[1:])
            else:
                coordinates.extend(step_coordinates)
        return MultiWaypointGeoJSONLineString(
            type="LineString",
            coordinates=coordinates,
        )
    except ValidationError as error:
        raise RoutingProviderError(
            "Routing provider returned malformed route step geometry."
        ) from error


def _parse_multi_waypoint_payload(
    payload: Any,
    request: MultiWaypointRouteRequest,
) -> MultiWaypointRouteResponse:
    if not isinstance(payload, dict):
        raise RoutingProviderError("Routing provider returned an invalid response.")
    if payload.get("code") == "NoRoute":
        raise NoRouteFoundError("No road route was found for the supplied waypoints.")
    if payload.get("code") == "NoSegment":
        raise InvalidWaypointError("A requested waypoint could not be snapped to a road.")
    if payload.get("code") != "Ok":
        raise RoutingProviderError("Routing provider reported a route error.")

    routes = payload.get("routes")
    if not isinstance(routes, list):
        raise RoutingProviderError("Routing provider returned a malformed route list.")
    if not routes:
        raise NoRouteFoundError("No road route was found for the supplied waypoints.")
    route = routes[0]
    if not isinstance(route, dict):
        raise RoutingProviderError("Routing provider returned a malformed route.")

    distance = route.get("distance")
    duration = route.get("duration")
    if (
        not _is_finite_provider_number(distance)
        or distance < 0
        or not _is_finite_provider_number(duration)
        or duration < 0
    ):
        raise RoutingProviderError("Routing provider returned invalid route metrics.")

    try:
        geometry = MultiWaypointGeoJSONLineString.model_validate(
            route.get("geometry")
        )
    except ValidationError as error:
        raise RoutingProviderError(
            "Routing provider returned malformed route geometry."
        ) from error

    provider_legs = route.get("legs")
    expected_leg_count = len(request.waypoints) - 1
    if not isinstance(provider_legs, list) or len(provider_legs) != expected_leg_count:
        raise RoutingProviderError("Routing provider returned an invalid route leg count.")

    legs: List[MultiWaypointRouteLeg] = []
    for index, provider_leg in enumerate(provider_legs):
        if not isinstance(provider_leg, dict):
            raise RoutingProviderError("Routing provider returned a malformed route leg.")
        leg_distance = provider_leg.get("distance")
        leg_duration = provider_leg.get("duration")
        if (
            not _is_finite_provider_number(leg_distance)
            or leg_distance < 0
            or not _is_finite_provider_number(leg_duration)
            or leg_duration < 0
        ):
            raise RoutingProviderError("Routing provider returned invalid route leg metrics.")
        legs.append(
            MultiWaypointRouteLeg(
                leg_index=index,
                origin_waypoint_id=request.waypoints[index].waypoint_id,
                destination_waypoint_id=request.waypoints[index + 1].waypoint_id,
                geometry=_leg_geometry_from_steps(provider_leg.get("steps")),
                distance_meters=leg_distance,
                duration_seconds=leg_duration,
            )
        )

    provider_waypoints = payload.get("waypoints")
    if (
        not isinstance(provider_waypoints, list)
        or len(provider_waypoints) != len(request.waypoints)
    ):
        raise RoutingProviderError("Routing provider returned an invalid waypoint count.")

    waypoints: List[MultiWaypointResultStop] = []
    for index, (provider_waypoint, requested_waypoint) in enumerate(
        zip(provider_waypoints, request.waypoints)
    ):
        if not isinstance(provider_waypoint, dict):
            raise RoutingProviderError("Routing provider returned a malformed waypoint.")
        location = provider_waypoint.get("location")
        snapped_coordinate = (
            _provider_coordinate(location)
            if location is not None
            else None
        )
        snap_distance = (
            _snap_distance_meters(requested_waypoint.coordinate, snapped_coordinate)
            if snapped_coordinate is not None
            else None
        )
        waypoints.append(
            MultiWaypointResultStop(
                waypoint_id=requested_waypoint.waypoint_id,
                role=requested_waypoint.role,
                order=index,
                original_coordinate=requested_waypoint.coordinate,
                snapped_coordinate=snapped_coordinate,
                snap_distance_meters=snap_distance,
            )
        )

    try:
        return MultiWaypointRouteResponse(
            request_id=request.request_id,
            status="success",
            geometry=geometry,
            distance_meters=distance,
            duration_seconds=duration,
            waypoints=waypoints,
            legs=legs,
        )
    except ValidationError as error:
        raise RoutingProviderError(
            "Routing provider returned an inconsistent multi-waypoint route."
        ) from error


def calculate_multi_waypoint_route(
    request: MultiWaypointRouteRequest,
) -> MultiWaypointRouteResponse:
    """Return an ordered OSRM route with validated per-leg geometry and metrics."""
    provider_request = urllib.request.Request(
        _multi_waypoint_url(request),
        headers={"Accept": "application/json"},
    )

    try:
        with _open_multi_waypoint_provider_request(provider_request) as response:
            raw_payload = response.read(MAX_PROVIDER_RESPONSE_BYTES + 1)
        if len(raw_payload) > MAX_PROVIDER_RESPONSE_BYTES:
            raise RoutingProviderError("Routing provider response exceeded the size limit.")
        payload = json.loads(raw_payload.decode("utf-8"))
    except urllib.error.HTTPError as error:
        raise RoutingProviderError(
            f"Routing provider returned HTTP {error.code}."
        ) from error
    except (TimeoutError, socket.timeout) as error:
        raise RoutingTimeoutError("Routing provider request timed out.") from error
    except urllib.error.URLError as error:
        if isinstance(error.reason, (TimeoutError, socket.timeout)):
            raise RoutingTimeoutError("Routing provider request timed out.") from error
        raise RoutingProviderError("Could not connect to the routing provider.") from error
    except (UnicodeDecodeError, json.JSONDecodeError) as error:
        raise RoutingProviderError("Routing provider returned invalid JSON.") from error
    except http.client.HTTPException as error:
        raise RoutingProviderError(
            "Routing provider returned an incomplete HTTP response."
        ) from error
    except OSError as error:
        raise RoutingProviderError("Could not read the routing provider response.") from error

    return _parse_multi_waypoint_payload(payload, request)
