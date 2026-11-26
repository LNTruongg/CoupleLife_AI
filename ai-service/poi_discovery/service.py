"""Route-corridor POI discovery using the existing restaurant metadata cache."""

import logging
import math
from collections.abc import Mapping
from typing import Any, Optional

import config as cfg
from common import fold
from embedding_provider import IncompatibleIndexError
from schemas import (
    RoutePoiCandidate,
    RoutePoiDiscoveryRequest,
    RoutePoiDiscoveryResponse,
)
from service import load_restaurant_metadata

from .route_corridor import RouteCorridor
from .ranking import rank_route_pois
from .osm_provider import (
    OSMProviderError,
    OSM_STATUS_DISABLED,
    OSM_STATUS_EMPTY,
    OSM_STATUS_FILTERED_EMPTY,
    OSM_STATUS_SUCCESS,
    canonical_category,
    discover_osm_pois,
)

logger = logging.getLogger("poi_discovery.service")


def _log_osm_outcome(
    *,
    status: str,
    duration_ms: Optional[float] = None,
    retry_count: int = 0,
    raw_element_count: Optional[int] = None,
    normalized_candidate_count: Optional[int] = None,
    eligible_candidate_count: Optional[int] = None,
    failure_category: Optional[str] = None,
    internal_dataset_fallback: bool = False,
) -> None:
    fields = {
        "event": "route_poi_provider_outcome",
        "provider": "openstreetmap",
        "status": status,
        "retry_count": max(0, retry_count),
        "internal_dataset_fallback": internal_dataset_fallback,
    }
    if duration_ms is not None:
        fields["duration_ms"] = max(0.0, duration_ms)
    if raw_element_count is not None:
        fields["raw_element_count"] = max(0, raw_element_count)
    if normalized_candidate_count is not None:
        fields["normalized_candidate_count"] = max(0, normalized_candidate_count)
    if eligible_candidate_count is not None:
        fields["eligible_candidate_count"] = max(0, eligible_candidate_count)
    if failure_category is not None:
        fields["failure_category"] = failure_category

    if status in {"timeout", "rate_limited", "unavailable", "invalid_response"}:
        log_method = logger.warning
    elif status == OSM_STATUS_DISABLED:
        log_method = logger.debug
    else:
        log_method = logger.info
    log_method("route_poi_provider_outcome", extra=fields)


def _optional_text(value: Any) -> Optional[str]:
    if value is None:
        return None
    text = str(value).strip()
    if not text or text.casefold() in {"nan", "none", "<na>"}:
        return None
    return text


def _optional_number(value: Any) -> Optional[float]:
    if value is None or isinstance(value, bool):
        return None
    try:
        number = float(value)
    except (TypeError, ValueError):
        return None
    return number if math.isfinite(number) else None


def _optional_integer(value: Any) -> Optional[int]:
    number = _optional_number(value)
    return int(number) if number is not None else None


def _valid_poi_coordinate(record: Mapping[str, Any]) -> Optional[tuple[float, float]]:
    latitude = _optional_number(record.get("latitude"))
    longitude = _optional_number(record.get("longitude"))
    if (
        latitude is None
        or longitude is None
        or not -90.0 <= latitude <= 90.0
        or not -180.0 <= longitude <= 180.0
    ):
        return None
    return latitude, longitude


def _matches_categories(category: Optional[str], categories: Optional[list[str]]) -> bool:
    if not categories:
        return True
    if category is None:
        return False
    category_values = {
        canonical_category(value)
        for value in category.replace("|", ";").split(";")
        if value.strip()
    }
    requested_values = {
        canonical_category(value)
        for value in categories
        if value.strip()
    }
    return any(
        requested in existing
        for requested in requested_values
        for existing in category_values
    )


def _candidate_identity(candidate: RoutePoiCandidate) -> tuple[Any, ...]:
    if candidate.poi_id:
        return ("id", candidate.poi_id.casefold())
    return (
        "fields",
        fold(candidate.name or ""),
        fold(candidate.address or ""),
        candidate.latitude,
        candidate.longitude,
    )


def _candidate_distance_meters(left: RoutePoiCandidate, right: RoutePoiCandidate) -> float:
    latitude = math.radians((left.latitude + right.latitude) / 2.0)
    delta_latitude = math.radians(right.latitude - left.latitude)
    delta_longitude = math.radians(right.longitude - left.longitude)
    value = (
        math.sin(delta_latitude / 2.0) ** 2
        + math.cos(math.radians(left.latitude))
        * math.cos(math.radians(right.latitude))
        * math.sin(delta_longitude / 2.0) ** 2
    )
    return 2.0 * 6_371_000.0 * math.atan2(math.sqrt(value), math.sqrt(max(0.0, 1.0 - value)))


def _cross_provider_duplicate(left: RoutePoiCandidate, right: RoutePoiCandidate) -> bool:
    if {left.source_provider, right.source_provider} != {"internal", "openstreetmap"}:
        return False
    if not left.name or not right.name:
        return False
    if fold(left.name) != fold(right.name):
        return False
    if left.address and right.address and fold(left.address) != fold(right.address):
        return False
    return _candidate_distance_meters(left, right) <= 35.0


def _merge_duplicate_candidates(
    left: RoutePoiCandidate, right: RoutePoiCandidate
) -> RoutePoiCandidate:
    """Prefer the existing internal record while retaining OSM provenance."""
    preferred, secondary = (
        (left, right)
        if left.source_provider != "openstreetmap"
        else (right, left)
    )
    updates: dict[str, Any] = {}
    for field in ("category", "address", "district", "opening_hours"):
        if getattr(preferred, field) is None and getattr(secondary, field) is not None:
            updates[field] = getattr(secondary, field)
    if secondary.source_provider == "openstreetmap":
        updates["source_provider"] = (
            "internal+openstreetmap"
            if preferred.source_provider != "openstreetmap"
            else "openstreetmap"
        )
        if secondary.osm_id is not None:
            updates["osm_id"] = secondary.osm_id
        if secondary.osm_type is not None:
            updates["osm_type"] = secondary.osm_type
    return preferred.model_copy(update=updates)


def discover_route_pois(
    request: RoutePoiDiscoveryRequest,
    poi_dataset: Optional[Mapping[str, Mapping[str, Any]]] = None,
) -> RoutePoiDiscoveryResponse:
    """Find cached POIs within the requested distance of any route segment."""
    corridor = RouteCorridor(request.geometry.coordinates)
    candidates_by_identity: dict[tuple[Any, ...], RoutePoiCandidate] = {}

    osm_enabled = bool(getattr(cfg, "OSM_DISCOVERY_ENABLED", False))
    runtime_osm_fallback = False
    osm_result = None
    osm_record_ids: set[str] = set()
    osm_eligible_count = 0
    if poi_dataset is not None:
        # Explicit datasets are authoritative injection points. They must not
        # trigger either runtime loading or external discovery, including {}.
        records = list(poi_dataset.items())
    else:
        if not osm_enabled:
            _log_osm_outcome(status=OSM_STATUS_DISABLED)
        try:
            dataset = load_restaurant_metadata()
        except Exception as error:
            if not osm_enabled:
                logger.warning(
                    "Runtime POI dataset unavailable and OSM is disabled: %s",
                    type(error).__name__,
                )
                raise RuntimeError("Runtime POI dataset unavailable.") from None
            logger.warning(
                "Runtime POI dataset unavailable; attempting OSM fallback: %s",
                type(error).__name__,
            )
            try:
                osm_result = discover_osm_pois(request)
            except OSMProviderError as provider_error:
                failure = provider_error.failure
                _log_osm_outcome(
                    status=failure.status,
                    duration_ms=failure.duration_ms,
                    retry_count=failure.retry_count,
                    failure_category=failure.failure_category,
                    internal_dataset_fallback=True,
                )
                logger.warning(
                    "Runtime POI dataset and OSM discovery unavailable: %s",
                    type(provider_error).__name__,
                )
                raise OSMProviderError(
                    "Route POI discovery is unavailable."
                ) from None
            records = [
                (record["restaurant_id"], record)
                for record in osm_result
            ]
            runtime_osm_fallback = True
        else:
            records = list(dataset.items())

    if poi_dataset is None and osm_enabled and not runtime_osm_fallback:
        try:
            osm_result = discover_osm_pois(request)
            records.extend((record["restaurant_id"], record) for record in osm_result)
        except OSMProviderError as provider_error:
            failure = provider_error.failure
            _log_osm_outcome(
                status=failure.status,
                duration_ms=failure.duration_ms,
                retry_count=failure.retry_count,
                failure_category=failure.failure_category,
            )
            logger.warning(
                "OSM route discovery unavailable; continuing with internal POIs: %s",
                type(provider_error).__name__,
            )

    if osm_result is not None:
        osm_record_ids = {
            str(record.get("restaurant_id"))
            for record in osm_result
            if record.get("restaurant_id") is not None
        }

    total_dataset_items = len(records)
    rejected_category_count = 0
    rejected_invalid_coordinates = 0
    rejected_corridor_count = 0

    for source_id, record in records:
        if not isinstance(record, Mapping):
            continue
        category = _optional_text(record.get("category"))
        if not _matches_categories(category, request.categories):
            rejected_category_count += 1
            continue

        coordinates = _valid_poi_coordinate(record)
        if coordinates is None:
            rejected_invalid_coordinates += 1
            continue

        latitude, longitude = coordinates
        proximity = corridor.nearest_point((longitude, latitude))
        if proximity.distance_meters > request.corridor_radius_meters:
            rejected_corridor_count += 1
            continue

        if str(source_id) in osm_record_ids:
            osm_eligible_count += 1

        candidate = RoutePoiCandidate(
            poi_id=_optional_text(record.get("restaurant_id")) or _optional_text(source_id),
            source_provider=_optional_text(record.get("source_provider")) or "internal",
            osm_id=_optional_integer(record.get("osm_id")),
            osm_type=_optional_text(record.get("osm_type")),
            name=_optional_text(record.get("name")),
            category=category,
            address=_optional_text(record.get("address")),
            district=_optional_text(record.get("district")),
            latitude=latitude,
            longitude=longitude,
            price_min=_optional_integer(record.get("price_min")),
            price_max=_optional_integer(record.get("price_max")),
            price_mid=_optional_integer(record.get("price_mid")),
            community_stars=_optional_number(record.get("community_stars")),
            review_count=_optional_integer(record.get("review_count")),
            couple_score=_optional_number(record.get("couple_score")),
            opening_hours=_optional_text(record.get("opening_hours")),
            distance_to_route_meters=proximity.distance_meters,
            nearest_route_coordinate=proximity.nearest_coordinate,
            nearest_segment_index=proximity.segment_index,
        )
        identity = _candidate_identity(candidate)
        current = candidates_by_identity.get(identity)
        if current is not None:
            if candidate.distance_to_route_meters < current.distance_to_route_meters:
                candidates_by_identity[identity] = candidate
            continue
        duplicate_identity = next(
            (
                existing_identity
                for existing_identity, existing_candidate in candidates_by_identity.items()
                if _cross_provider_duplicate(existing_candidate, candidate)
            ),
            None,
        )
        if duplicate_identity is not None:
            candidates_by_identity[duplicate_identity] = _merge_duplicate_candidates(
                candidates_by_identity[duplicate_identity], candidate
            )
        else:
            candidates_by_identity[identity] = candidate

    logger.info(
        "Route POI discovery evaluated %d items: %d outside corridor (>%.1fm), "
        "%d invalid coords, %d category filtered -> %d eligible candidates",
        total_dataset_items,
        rejected_corridor_count,
        request.corridor_radius_meters,
        rejected_invalid_coordinates,
        rejected_category_count,
        len(candidates_by_identity),
    )

    if osm_result is not None:
        outcome_status = getattr(
            osm_result,
            "status",
            OSM_STATUS_SUCCESS if len(osm_result) > 0 else OSM_STATUS_EMPTY,
        )
        if outcome_status != OSM_STATUS_EMPTY and osm_eligible_count == 0:
            outcome_status = OSM_STATUS_FILTERED_EMPTY
        elif osm_eligible_count > 0:
            outcome_status = OSM_STATUS_SUCCESS
        _log_osm_outcome(
            status=outcome_status,
            duration_ms=getattr(osm_result, "duration_ms", None),
            retry_count=getattr(osm_result, "retry_count", 0),
            raw_element_count=getattr(osm_result, "raw_element_count", len(osm_result)),
            normalized_candidate_count=getattr(
                osm_result,
                "normalized_candidate_count",
                len(osm_result),
            ),
            eligible_candidate_count=osm_eligible_count,
            internal_dataset_fallback=runtime_osm_fallback,
        )

    candidates = sorted(
        candidates_by_identity.values(),
        key=lambda candidate: (
            candidate.distance_to_route_meters,
            candidate.poi_id or "",
            candidate.name or "",
        ),
    )
    return RoutePoiDiscoveryResponse(
        candidates=candidates,
        candidate_count=len(candidates),
        corridor_radius_meters=request.corridor_radius_meters,
    )


class PreferenceRankingUnavailable(RuntimeError):
    """Raised when an explicit semantic preference cannot be evaluated locally."""


def _semantic_preference_scores(query: str) -> dict[str, float]:
    try:
        from semantic import search

        matches = search(query, k=10_000, evidence=0)
    except (ImportError, OSError, RuntimeError, IncompatibleIndexError) as error:
        raise PreferenceRankingUnavailable(
            "The local semantic preference index is unavailable."
        ) from error

    scores = {}
    for restaurant_id, semantic_match in matches[
        ["restaurant_id", "semantic_match"]
    ].itertuples(index=False, name=None):
        score = _optional_number(semantic_match)
        if score is not None:
            scores[str(restaurant_id)] = score
    return scores


def discover_and_rank_route_pois(
    request: RoutePoiDiscoveryRequest,
    poi_dataset: Optional[Mapping[str, Mapping[str, Any]]] = None,
) -> RoutePoiDiscoveryResponse:
    """Discover corridor candidates, then rank them without changing discovery filters."""
    discovery = discover_route_pois(request, poi_dataset)
    semantic_scores = None
    if request.preference_query and discovery.candidates:
        try:
            semantic_scores = _semantic_preference_scores(request.preference_query)
        except PreferenceRankingUnavailable as error:
            logger.warning("Không thể chấm điểm semantic preference (%s); tiếp tục xếp hạng theo các tiêu chí hành lang.", type(error).__name__)
            semantic_scores = None

    ranked_candidates, ranking = rank_route_pois(
        discovery.candidates,
        request,
        semantic_scores=semantic_scores,
    )
    effective_limit = request.limit if request.limit is not None else cfg.ROUTE_POI_DEFAULT_LIMIT
    if effective_limit and len(ranked_candidates) > effective_limit:
        ranked_candidates = ranked_candidates[:effective_limit]

    return RoutePoiDiscoveryResponse(
        candidates=ranked_candidates,
        candidate_count=len(ranked_candidates),
        corridor_radius_meters=discovery.corridor_radius_meters,
        ranking=ranking,
    )
