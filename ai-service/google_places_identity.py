"""Transient Google Places identity resolution for already-selected POIs.

This module deliberately does not persist Google response data or participate in
POI discovery/ranking.  It returns a provider-neutral result that callers may
use to improve a Maps URL while retaining the application's canonical identity.
"""

from __future__ import annotations

import math
import re
import unicodedata
from dataclasses import dataclass
from difflib import SequenceMatcher
from typing import Any, Mapping, Optional, Sequence

import httpx

try:
    import config
except ImportError:  # pragma: no cover - package-style imports
    from . import config


GOOGLE_PLACES_SEARCH_URL = "https://places.googleapis.com/v1/places:searchNearby"
FIELD_MASK = (
    "places.id,places.displayName,places.location,"
    "places.formattedAddress,places.types"
)

MIN_MATCH_SCORE = 0.62
MIN_SCORE_MARGIN = 0.12
MAX_MATCH_DISTANCE_METERS = 250.0


class GooglePlacesResolutionError(Exception):
    """Sanitized provider failure; the original exception is never exposed."""


@dataclass(frozen=True)
class SourcePoi:
    poi_id: str
    name: str
    latitude: float
    longitude: float
    category: Optional[str] = None
    address: Optional[str] = None


@dataclass(frozen=True)
class GooglePlaceCandidate:
    place_id: str
    name: str
    latitude: float
    longitude: float
    address: Optional[str]
    types: tuple[str, ...]


@dataclass(frozen=True)
class GooglePlaceResolution:
    poi_id: str
    status: str
    google_place_id: Optional[str] = None
    confidence: Optional[float] = None
    method: Optional[str] = None
    reason: Optional[str] = None


def _valid_coordinate(latitude: float, longitude: float) -> bool:
    return (
        math.isfinite(latitude)
        and math.isfinite(longitude)
        and -90 <= latitude <= 90
        and -180 <= longitude <= 180
    )


def normalize_for_match(value: Optional[str]) -> str:
    """Normalize only for comparison; never replace the displayed source value."""
    if not value:
        return ""
    folded = unicodedata.normalize("NFKD", value)
    folded = "".join(char for char in folded if not unicodedata.combining(char))
    folded = folded.casefold()
    folded = re.sub(r"[^\w\s]", " ", folded, flags=re.UNICODE)
    return re.sub(r"\s+", " ", folded).strip()


def _similarity(left: Optional[str], right: Optional[str]) -> float:
    left_normalized = normalize_for_match(left)
    right_normalized = normalize_for_match(right)
    if not left_normalized or not right_normalized:
        return 0.0
    return SequenceMatcher(None, left_normalized, right_normalized).ratio()


def _distance_meters(source: SourcePoi, candidate: GooglePlaceCandidate) -> float:
    earth_radius = 6_371_000.0
    lat1, lat2 = math.radians(source.latitude), math.radians(candidate.latitude)
    d_lat = lat2 - lat1
    d_lon = math.radians(candidate.longitude - source.longitude)
    value = (
        math.sin(d_lat / 2) ** 2
        + math.cos(lat1) * math.cos(lat2) * math.sin(d_lon / 2) ** 2
    )
    return earth_radius * 2 * math.asin(min(1.0, math.sqrt(value)))


def _category_compatible(source_category: Optional[str], types: Sequence[str]) -> bool:
    if not source_category:
        return True
    source = normalize_for_match(source_category)
    google_types = {normalize_for_match(item) for item in types}
    aliases = {
        "restaurant": {"restaurant", "meal takeaway", "meal delivery"},
        "cafe": {"cafe", "coffee shop"},
        "bar": {"bar", "night club"},
        "attraction": {"tourist attraction", "museum", "park", "landmark"},
    }
    expected = aliases.get(source, {source})
    return bool(expected & google_types)


def _score(source: SourcePoi, candidate: GooglePlaceCandidate) -> tuple[float, float]:
    distance = _distance_meters(source, candidate)
    distance_score = max(0.0, 1.0 - distance / MAX_MATCH_DISTANCE_METERS)
    name_score = _similarity(source.name, candidate.name)
    address_score = _similarity(source.address, candidate.address) if source.address else 0.0
    address_weight = 0.15 if source.address else 0.0
    category_score = 1.0 if _category_compatible(source.category, candidate.types) else 0.0
    score = (
        distance_score * 0.45
        + name_score * 0.35
        + address_score * address_weight
        + category_score * (0.20 - address_weight)
    )
    return max(0.0, min(1.0, score)), distance


def parse_nearby_candidates(payload: Mapping[str, Any]) -> list[GooglePlaceCandidate]:
    raw_places = payload.get("places")
    if raw_places is None:
        return []
    if not isinstance(raw_places, list):
        raise GooglePlacesResolutionError("Google Places returned an invalid response.")

    candidates: list[GooglePlaceCandidate] = []
    for raw in raw_places:
        if not isinstance(raw, Mapping):
            raise GooglePlacesResolutionError("Google Places returned an invalid response.")
        place_id = raw.get("id")
        display_name = raw.get("displayName")
        location = raw.get("location")
        if not isinstance(place_id, str) or not place_id.strip():
            continue
        if not isinstance(display_name, Mapping) or not isinstance(display_name.get("text"), str):
            continue
        if not isinstance(location, Mapping):
            continue
        latitude, longitude = location.get("latitude"), location.get("longitude")
        if not isinstance(latitude, (int, float)) or not isinstance(longitude, (int, float)):
            continue
        latitude, longitude = float(latitude), float(longitude)
        if not _valid_coordinate(latitude, longitude):
            continue
        address = raw.get("formattedAddress")
        types = raw.get("types", [])
        if not isinstance(types, list) or not all(isinstance(item, str) for item in types):
            types = []
        candidates.append(GooglePlaceCandidate(
            place_id=place_id.strip(),
            name=display_name["text"].strip(),
            latitude=latitude,
            longitude=longitude,
            address=address if isinstance(address, str) else None,
            types=tuple(types),
        ))
    return candidates


def resolve_candidate(source: SourcePoi, candidates: Sequence[GooglePlaceCandidate]) -> GooglePlaceResolution:
    if not _valid_coordinate(source.latitude, source.longitude):
        return GooglePlaceResolution(source.poi_id, "not_found", reason="invalid_source_coordinates")

    scored: list[tuple[float, float, GooglePlaceCandidate]] = []
    for candidate in candidates:
        score, distance = _score(source, candidate)
        if distance <= MAX_MATCH_DISTANCE_METERS and _category_compatible(source.category, candidate.types):
            scored.append((score, distance, candidate))
    scored.sort(key=lambda item: (-item[0], item[1], item[2].place_id))
    if not scored or scored[0][0] < MIN_MATCH_SCORE:
        return GooglePlaceResolution(source.poi_id, "not_found", reason="no_candidate_met_threshold")
    if len(scored) > 1 and scored[0][0] - scored[1][0] < MIN_SCORE_MARGIN:
        return GooglePlaceResolution(source.poi_id, "ambiguous", confidence=scored[0][0], reason="candidates_too_close")
    return GooglePlaceResolution(
        poi_id=source.poi_id,
        status="matched",
        google_place_id=scored[0][2].place_id,
        confidence=round(scored[0][0], 4),
        method="nearby_search",
    )


def resolve_selected_poi(source: SourcePoi) -> GooglePlaceResolution:
    """Resolve one selected POI without persisting or changing application state."""
    if not _valid_coordinate(source.latitude, source.longitude):
        return GooglePlaceResolution(source.poi_id, "not_found", reason="invalid_source_coordinates")
    api_key = str(getattr(config, "GOOGLE_PLACES_API_KEY", "") or "").strip()
    if not api_key:
        return GooglePlaceResolution(source.poi_id, "unavailable", reason="provider_not_configured")

    radius = float(getattr(config, "GOOGLE_PLACES_SEARCH_RADIUS_METERS", 150.0))
    max_results = int(getattr(config, "GOOGLE_PLACES_MAX_RESULTS", 10))
    timeout = float(getattr(config, "GOOGLE_PLACES_TIMEOUT_SECONDS", 8.0))
    if not math.isfinite(radius) or not 1 <= radius <= 5000:
        return GooglePlaceResolution(source.poi_id, "unavailable", reason="invalid_provider_configuration")
    if not 1 <= max_results <= 20 or not math.isfinite(timeout) or timeout <= 0:
        return GooglePlaceResolution(source.poi_id, "unavailable", reason="invalid_provider_configuration")

    body: dict[str, Any] = {
        "maxResultCount": max_results,
        "locationRestriction": {
            "circle": {
                "center": {"latitude": source.latitude, "longitude": source.longitude},
                "radius": radius,
            }
        },
    }
    category = normalize_for_match(source.category)
    type_map = {"restaurant": "restaurant", "cafe": "cafe", "bar": "bar", "attraction": "tourist_attraction"}
    if category in type_map:
        body["includedTypes"] = [type_map[category]]

    try:
        with httpx.Client(timeout=timeout, trust_env=False) as client:
            response = client.post(
                GOOGLE_PLACES_SEARCH_URL,
                json=body,
                headers={"X-Goog-Api-Key": api_key, "X-Goog-FieldMask": FIELD_MASK},
            )
            if response.status_code in {401, 403, 429} or response.status_code >= 500:
                return GooglePlaceResolution(source.poi_id, "unavailable", reason="provider_request_failed")
            response.raise_for_status()
            payload = response.json()
    except (httpx.TimeoutException, httpx.RequestError, httpx.HTTPError, ValueError):
        return GooglePlaceResolution(source.poi_id, "unavailable", reason="provider_request_failed")

    try:
        candidates = parse_nearby_candidates(payload)
    except GooglePlacesResolutionError:
        return GooglePlaceResolution(source.poi_id, "unavailable", reason="invalid_provider_response")
    if not candidates:
        return GooglePlaceResolution(source.poi_id, "not_found", reason="no_candidates")
    return resolve_candidate(source, candidates)
