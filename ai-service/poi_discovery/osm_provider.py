"""Small, bounded Overpass provider for route-corridor POI discovery."""

from __future__ import annotations

import logging
import math
import re
import time
from dataclasses import dataclass
from typing import Any, Mapping, Optional

import httpx

import config as cfg
from common import fold
from schemas import RoutePoiDiscoveryRequest

logger = logging.getLogger("poi_discovery.osm_provider")

OSM_STATUS_DISABLED = "disabled"
OSM_STATUS_SUCCESS = "success"
OSM_STATUS_EMPTY = "empty"
OSM_STATUS_FILTERED_EMPTY = "filtered_empty"
OSM_STATUS_TIMEOUT = "timeout"
OSM_STATUS_RATE_LIMITED = "rate_limited"
OSM_STATUS_UNAVAILABLE = "unavailable"
OSM_STATUS_INVALID_RESPONSE = "invalid_response"

OSM_CATEGORY_FILTERS: dict[str, tuple[tuple[str, Optional[str]], ...]] = {
    "restaurant": (("amenity", "restaurant"), ("amenity", "fast_food"), ("amenity", "food_court")),
    "cafe": (("amenity", "cafe"),),
    "food": (("amenity", "restaurant"), ("amenity", "fast_food"), ("amenity", "food_court")),
    "drink": (("amenity", "cafe"), ("amenity", "bar"), ("amenity", "pub")),
    "bar": (("amenity", "bar"), ("amenity", "pub")),
    "attraction": (("tourism", "attraction"), ("tourism", "museum"), ("tourism", "gallery")),
    "tourism": (("tourism", "attraction"), ("tourism", "museum"), ("tourism", "gallery")),
    "park": (("leisure", "park"), ("leisure", "garden")),
    "shopping": (("shop", "mall"), ("shop", "supermarket"), ("shop", "department_store"), ("shop", "books"), ("shop", "gift")),
    "entertainment": (("amenity", "cinema"), ("amenity", "theatre"), ("leisure", "sports_centre")),
}
DEFAULT_CATEGORY_FILTERS = tuple(
    filter_item
    for filters in OSM_CATEGORY_FILTERS.values()
    for filter_item in filters
)

_CANONICAL_CATEGORY_ALIASES = {
    "bar": "cafe",
    "drink": "cafe",
    "food": "restaurant",
    "tourism": "attraction",
    "ca phe": "cafe",
    "coffee": "cafe",
    "coffee shop": "cafe",
    "do an": "food",
    "an uong": "food",
    "nha hang": "restaurant",
    "quan an": "restaurant",
    "cong vien": "park",
    "mua sam": "shopping",
    "du lich": "tourism",
    "tham quan": "attraction",
    "giai tri": "entertainment",
}

_QUERY_CATEGORY_ALIASES = {
    "ca phe": "cafe",
    "coffee": "cafe",
    "coffee shop": "cafe",
    "do an": "food",
    "an uong": "food",
    "nha hang": "restaurant",
    "quan an": "restaurant",
    "cong vien": "park",
    "mua sam": "shopping",
    "du lich": "tourism",
    "tham quan": "attraction",
    "giai tri": "entertainment",
}


def canonical_category(value: Any) -> Optional[str]:
    if value is None:
        return None
    normalized = fold(str(value)).strip().lower()
    return _CANONICAL_CATEGORY_ALIASES.get(normalized, normalized) or None


@dataclass(frozen=True)
class OSMProviderFailure:
    status: str = OSM_STATUS_UNAVAILABLE
    failure_category: str = "unknown_provider_error"
    duration_ms: Optional[float] = None
    retry_count: int = 0


class OSMDiscoveryResult(list[dict[str, Any]]):
    """List-compatible normalized records plus internal provider telemetry."""

    def __init__(
        self,
        records: list[dict[str, Any]],
        *,
        status: str,
        duration_ms: float,
        retry_count: int,
        raw_element_count: int,
        normalized_candidate_count: int,
    ) -> None:
        super().__init__(records)
        self.status = status
        self.duration_ms = max(0.0, duration_ms)
        self.retry_count = max(0, retry_count)
        self.raw_element_count = max(0, raw_element_count)
        self.normalized_candidate_count = max(0, normalized_candidate_count)


class OSMProviderError(RuntimeError):
    """Raised for an OSM request or response failure."""

    def __init__(self, message: str = "OSM discovery request failed.", *, failure: Optional[OSMProviderFailure] = None):
        super().__init__(message)
        self.failure = failure or OSMProviderFailure()


def _failure_for_error(error: Exception) -> OSMProviderFailure:
    if isinstance(error, httpx.TimeoutException):
        return OSMProviderFailure(status=OSM_STATUS_TIMEOUT, failure_category="timeout")
    if isinstance(error, httpx.HTTPStatusError):
        status_code = error.response.status_code
        if status_code == 429:
            return OSMProviderFailure(
                status=OSM_STATUS_RATE_LIMITED,
                failure_category="http_429",
            )
        if 500 <= status_code <= 599:
            return OSMProviderFailure(
                status=OSM_STATUS_UNAVAILABLE,
                failure_category="http_5xx",
            )
        return OSMProviderFailure(
            status=OSM_STATUS_UNAVAILABLE,
            failure_category="http_error",
        )
    if isinstance(error, httpx.RequestError):
        return OSMProviderFailure(
            status=OSM_STATUS_UNAVAILABLE,
            failure_category="connection_error",
        )
    if isinstance(error, ValueError):
        return OSMProviderFailure(
            status=OSM_STATUS_INVALID_RESPONSE,
            failure_category="invalid_json",
        )
    if isinstance(error, OSMProviderError):
        return OSMProviderFailure(
            status=OSM_STATUS_INVALID_RESPONSE,
            failure_category="invalid_structure",
        )
    return OSMProviderFailure()


def _finite_coordinate(value: Any, minimum: float, maximum: float) -> Optional[float]:
    if isinstance(value, bool):
        return None
    try:
        number = float(value)
    except (TypeError, ValueError):
        return None
    return number if math.isfinite(number) and minimum <= number <= maximum else None


def _sample_route_points(
    coordinates: list[tuple[float, float]], max_points: int
) -> list[tuple[float, float]]:
    if max_points <= 0:
        return []
    if max_points == 1:
        return coordinates[:1]
    if len(coordinates) <= max_points:
        return coordinates

    # Sample by accumulated route distance rather than vertex index. Route
    # geometries often contain dense points in one section and sparse points
    # in another; index-based sampling can otherwise omit a long section.
    cumulative_distances = [0.0]
    for previous, current in zip(coordinates, coordinates[1:]):
        cumulative_distances.append(
            cumulative_distances[-1] + _coordinate_distance_meters(previous, current)
        )

    total_distance = cumulative_distances[-1]
    if total_distance <= 0.0:
        indexes = [round(index * (len(coordinates) - 1) / (max_points - 1)) for index in range(max_points)]
        return [coordinates[index] for index in dict.fromkeys(indexes)]

    targets = [total_distance * index / (max_points - 1) for index in range(max_points)]
    indexes = []
    for target in targets:
        index = min(
            range(len(cumulative_distances)),
            key=lambda candidate: abs(cumulative_distances[candidate] - target),
        )
        indexes.append(index)
    return [coordinates[index] for index in dict.fromkeys(indexes)]


def _coordinate_distance_meters(
    first: tuple[float, float], second: tuple[float, float]
) -> float:
    """Return a stable great-circle distance for route sampling."""
    first_longitude, first_latitude = first
    second_longitude, second_latitude = second
    earth_radius_meters = 6_371_000.0
    latitude_delta = math.radians(second_latitude - first_latitude)
    longitude_delta = math.radians(second_longitude - first_longitude)
    first_latitude = math.radians(first_latitude)
    second_latitude = math.radians(second_latitude)
    haversine = (
        math.sin(latitude_delta / 2) ** 2
        + math.cos(first_latitude)
        * math.cos(second_latitude)
        * math.sin(longitude_delta / 2) ** 2
    )
    return earth_radius_meters * 2 * math.atan2(math.sqrt(haversine), math.sqrt(1 - haversine))


def _category_filters(categories: Optional[list[str]]) -> list[tuple[str, Optional[str]]]:
    if not categories:
        return list(dict.fromkeys(DEFAULT_CATEGORY_FILTERS))
    filters: list[tuple[str, Optional[str]]] = []
    for category in categories:
        normalized = fold(category).strip().lower()
        query_category = _QUERY_CATEGORY_ALIASES.get(normalized, normalized)
        filters.extend(OSM_CATEGORY_FILTERS.get(query_category, ()))
    return list(dict.fromkeys(filters)) or list(dict.fromkeys(DEFAULT_CATEGORY_FILTERS))


def _tag_selectors(filters: list[tuple[str, Optional[str]]]) -> list[str]:
    """Combine same-key filters to keep the bounded query compact."""
    grouped: dict[str, list[str]] = {}
    presence_only: set[str] = set()
    for key, value in filters:
        if value is None:
            presence_only.add(key)
            continue
        grouped.setdefault(key, [])
        if value not in grouped[key]:
            grouped[key].append(value)

    selectors: list[str] = []
    for key in dict.fromkeys([key for key, _ in filters]):
        if key in presence_only:
            selectors.append(f'["{key}"]')
            continue
        values = grouped.get(key, [])
        if len(values) == 1:
            selectors.append(f'["{key}"="{values[0]}"]')
        elif values:
            pattern = "|".join(re.escape(value) for value in values)
            selectors.append(f'["{key}"~"^(?:{pattern})$"]')
    return selectors


def build_overpass_query(request: RoutePoiDiscoveryRequest) -> str:
    """Build a bounded route-point query using only fixed tag filters."""
    points = _sample_route_points(
        list(request.geometry.coordinates),
        max(2, int(getattr(cfg, "OSM_MAX_ROUTE_POINTS", 8))),
    )
    # preferred_categories are soft ranking inputs and must not narrow
    # geographic discovery. Only explicit categories are hard filters.
    filters = _category_filters(request.categories)
    radius = int(round(request.corridor_radius_meters))
    statements = []
    for longitude, latitude in points:
        for selector in _tag_selectors(filters):
            statements.append(f"nwr(around:{radius},{latitude:.6f},{longitude:.6f}){selector};")
    return "[out:json][timeout:20];\n(\n" + "\n".join(statements) + "\n);\nout center tags;"


def _text(value: Any) -> Optional[str]:
    if value is None:
        return None
    cleaned = str(value).strip()
    return cleaned or None


def _element_coordinate(element: Mapping[str, Any]) -> Optional[tuple[float, float]]:
    latitude = element.get("lat")
    longitude = element.get("lon")
    if isinstance(element.get("center"), Mapping):
        latitude = element["center"].get("lat", latitude)
        longitude = element["center"].get("lon", longitude)
    latitude = _finite_coordinate(latitude, -90.0, 90.0)
    longitude = _finite_coordinate(longitude, -180.0, 180.0)
    return (latitude, longitude) if latitude is not None and longitude is not None else None


def _address(tags: Mapping[str, Any]) -> Optional[str]:
    if tags.get("addr:full"):
        return _text(tags["addr:full"])
    parts = [
        _text(tags.get("addr:housenumber")),
        _text(tags.get("addr:street")),
        _text(tags.get("addr:suburb")),
        _text(tags.get("addr:city")),
    ]
    result = ", ".join(part for part in parts if part)
    return result or None


def _category(tags: Mapping[str, Any]) -> Optional[str]:
    amenity = _text(tags.get("amenity"))
    tourism = _text(tags.get("tourism"))
    leisure = _text(tags.get("leisure"))
    shop = _text(tags.get("shop"))
    raw = amenity or tourism or leisure or shop
    if raw in {"fast_food", "food_court", "restaurant"}:
        return "restaurant"
    if raw in {"cafe", "bar", "pub"}:
        return "cafe"
    if raw in {"park", "garden"}:
        return "park"
    if raw in {"attraction", "museum", "gallery"}:
        return "attraction"
    if raw in {"cinema", "theatre", "sports_centre"}:
        return "entertainment"
    return canonical_category("shopping" if shop else raw)


def normalize_osm_element(element: Mapping[str, Any]) -> Optional[dict[str, Any]]:
    """Normalize one Overpass node/way/relation; unusable elements are rejected."""
    element_id = element.get("id")
    element_type = _text(element.get("type"))
    tags = element.get("tags")
    if not isinstance(element_id, int) or element_id <= 0 or element_type not in {"node", "way", "relation"}:
        return None
    if not isinstance(tags, Mapping):
        return None
    name = _text(tags.get("name"))
    coordinate = _element_coordinate(element)
    if not name or coordinate is None:
        return None
    latitude, longitude = coordinate
    return {
        "restaurant_id": f"osm_{element_type}_{element_id}",
        "source_provider": "openstreetmap",
        "source_origin": "openstreetmap_overpass",
        "osm_id": element_id,
        "osm_type": element_type,
        "name": name,
        "category": _category(tags),
        "address": _address(tags),
        "district": _text(tags.get("addr:district")),
        "latitude": latitude,
        "longitude": longitude,
        "opening_hours": _text(tags.get("opening_hours")),
        "website": _text(tags.get("website") or tags.get("contact:website")),
        "phone": _text(tags.get("phone") or tags.get("contact:phone")),
        "raw_tags": dict(tags),
    }


def parse_overpass_response(payload: Any, max_elements: Optional[int] = None) -> list[dict[str, Any]]:
    if not isinstance(payload, Mapping) or not isinstance(payload.get("elements"), list):
        raise OSMProviderError("Overpass response did not contain an elements list.")
    limit = max_elements if max_elements is not None else int(getattr(cfg, "OSM_MAX_ELEMENTS", 500))
    results = []
    for element in payload["elements"][:max(0, limit)]:
        if isinstance(element, Mapping):
            normalized = normalize_osm_element(element)
            if normalized is not None:
                results.append(normalized)
    return list({item["restaurant_id"]: item for item in results}.values())


def discover_osm_pois(request: RoutePoiDiscoveryRequest) -> OSMDiscoveryResult:
    """Fetch route candidates once; failures are handled by the caller."""
    query = build_overpass_query(request)
    timeout = float(getattr(cfg, "OSM_TIMEOUT_SECONDS", 12.0))
    retries = max(0, int(getattr(cfg, "OSM_MAX_RETRIES", 1)))
    endpoint = str(getattr(cfg, "OSM_OVERPASS_URL", "https://overpass-api.de/api/interpreter"))
    last_error: Optional[Exception] = None
    started = time.perf_counter()
    for attempt in range(retries + 1):
        try:
            with httpx.Client(timeout=timeout, headers={"User-Agent": "CoupleLifeAI/1.0 OSM route discovery"}) as client:
                response = client.post(endpoint, data={"data": query})
                response.raise_for_status()
                payload = response.json()
                raw_element_count = (
                    len(payload.get("elements", []))
                    if isinstance(payload, Mapping) and isinstance(payload.get("elements"), list)
                    else 0
                )
                records = parse_overpass_response(payload)
                duration_ms = (time.perf_counter() - started) * 1000.0
                return OSMDiscoveryResult(
                    records,
                    status=(
                        OSM_STATUS_EMPTY
                        if raw_element_count == 0
                        else OSM_STATUS_FILTERED_EMPTY
                        if len(records) == 0
                        else OSM_STATUS_SUCCESS
                    ),
                    duration_ms=duration_ms,
                    retry_count=attempt,
                    raw_element_count=raw_element_count,
                    normalized_candidate_count=len(records),
                )
        except (httpx.HTTPError, ValueError, OSMProviderError) as error:
            last_error = error
            if attempt < retries:
                time.sleep(min(0.25 * (attempt + 1), 1.0))
    failure = _failure_for_error(last_error) if last_error is not None else OSMProviderFailure()
    failure = OSMProviderFailure(
        status=failure.status,
        failure_category=failure.failure_category,
        duration_ms=max(0.0, (time.perf_counter() - started) * 1000.0),
        retry_count=retries,
    )
    raise OSMProviderError(failure=failure) from None
