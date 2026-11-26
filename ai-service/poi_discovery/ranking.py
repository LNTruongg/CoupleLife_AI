"""Deterministic, explainable ranking for route-corridor POI candidates."""

import math
from collections import Counter
from collections.abc import Mapping, Sequence
from dataclasses import dataclass
from typing import Optional

import config as cfg
from common import fold
from schemas import RoutePoiCandidate, RoutePoiDiscoveryRequest, RoutePoiRankingMetadata

from .osm_provider import canonical_category
from .route_corridor import EARTH_RADIUS_METERS


@dataclass(frozen=True)
class _StaticSignals:
    route_progress: Optional[float]
    route_proximity: float
    preference_relevance: Optional[float]
    poi_quality: float
    quality_source: str
    data_confidence: float
    category_key: str


def _finite_number(value: object) -> Optional[float]:
    if value is None or isinstance(value, bool):
        return None
    try:
        number = float(value)
    except (TypeError, ValueError):
        return None
    return number if math.isfinite(number) else None


def _valid_coordinate(latitude: object, longitude: object) -> bool:
    lat = _finite_number(latitude)
    lon = _finite_number(longitude)
    return (
        lat is not None
        and lon is not None
        and -90.0 <= lat <= 90.0
        and -180.0 <= lon <= 180.0
    )


def _haversine_meters(left: Sequence[float], right: Sequence[float]) -> float:
    longitude_1, latitude_1 = map(math.radians, left)
    longitude_2, latitude_2 = map(math.radians, right)
    delta_latitude = latitude_2 - latitude_1
    delta_longitude = longitude_2 - longitude_1
    value = (
        math.sin(delta_latitude / 2.0) ** 2
        + math.cos(latitude_1)
        * math.cos(latitude_2)
        * math.sin(delta_longitude / 2.0) ** 2
    )
    return 2.0 * EARTH_RADIUS_METERS * math.atan2(
        math.sqrt(value),
        math.sqrt(max(0.0, 1.0 - value)),
    )


def _route_progress(
    candidate: RoutePoiCandidate,
    request: RoutePoiDiscoveryRequest,
    cumulative_lengths: Sequence[float],
    total_length: float,
) -> Optional[float]:
    segment_index = candidate.nearest_segment_index
    coordinates = request.geometry.coordinates
    nearest_coordinate = candidate.nearest_route_coordinate
    if (
        total_length <= 0.0
        or segment_index < 0
        or segment_index >= len(coordinates) - 1
        or not isinstance(nearest_coordinate, (tuple, list))
        or len(nearest_coordinate) != 2
        or not _valid_coordinate(nearest_coordinate[1], nearest_coordinate[0])
    ):
        return None

    start = coordinates[segment_index]
    segment_length = cumulative_lengths[segment_index + 1] - cumulative_lengths[segment_index]
    if segment_length <= 0.0:
        segment_offset = 0.0
    else:
        segment_offset = min(
            segment_length,
            max(0.0, _haversine_meters(start, nearest_coordinate)),
        )
    progress = (cumulative_lengths[segment_index] + segment_offset) / total_length
    return min(1.0, max(0.0, progress))


def _route_lengths(request: RoutePoiDiscoveryRequest) -> tuple[list[float], float]:
    coordinates = request.geometry.coordinates
    cumulative = [0.0]
    for start, end in zip(coordinates, coordinates[1:]):
        cumulative.append(cumulative[-1] + _haversine_meters(start, end))
    return cumulative, cumulative[-1]


def _category_relevance(
    category: Optional[str],
    preferred_categories: Sequence[str],
) -> Optional[float]:
    requested = {
        canonical_category(value)
        for value in preferred_categories
        if canonical_category(value)
    }
    if not requested:
        return None
    if not category:
        return 0.0

    available = [
        canonical_category(value)
        for value in category.replace("|", ";").split(";")
        if canonical_category(value)
    ]
    matched = sum(
        any(preference == value or preference in value or value in preference for value in available)
        for preference in requested
    )
    return matched / len(requested)


def _intent_category_keys(category: Optional[str]) -> set[str]:
    if not category:
        return set()
    keys = set()
    for value in category.replace("|", ";").split(";"):
        canonical = canonical_category(value)
        if not canonical:
            continue
        keys.add(
            cfg.ROUTE_POI_INTENT_CATEGORY_ALIASES.get(canonical, canonical)
        )
    return keys


def _requested_intents(
    preferred_categories: Sequence[str],
    preference_query: Optional[str],
) -> set[str]:
    text = " ".join(
        fold(value)
        for value in (*preferred_categories, preference_query or "")
        if fold(value)
    )
    return {
        intent
        for intent, aliases in cfg.ROUTE_POI_INTENT_ALIASES.items()
        if any(fold(alias) and fold(alias) in text for alias in aliases)
    }


def _intent_relevance(
    category: Optional[str],
    preferred_categories: Sequence[str],
    preference_query: Optional[str],
) -> Optional[float]:
    intents = _requested_intents(preferred_categories, preference_query)
    if not intents:
        return None
    category_keys = _intent_category_keys(category)
    scores = [
        cfg.ROUTE_POI_INTENT_RELEVANCE[intent][category_key] / 5.0
        for intent in intents
        for category_key in category_keys
        if category_key in cfg.ROUTE_POI_INTENT_RELEVANCE.get(intent, {})
    ]
    return max(scores, default=0.0)


def _normalized_semantic_scores(
    candidates: Sequence[RoutePoiCandidate],
    raw_scores: Optional[Mapping[str, float]],
) -> Optional[dict[str, float]]:
    if not raw_scores:
        return None
    available = {
        candidate.poi_id: score
        for candidate in candidates
        if candidate.poi_id is not None
        and (score := _finite_number(raw_scores.get(candidate.poi_id))) is not None
    }
    if not available:
        return None
    minimum = min(available.values())
    maximum = max(available.values())
    if maximum <= minimum:
        return {poi_id: 0.5 for poi_id in available}
    return {
        poi_id: (score - minimum) / (maximum - minimum)
        for poi_id, score in available.items()
    }


def _preference_relevance(
    candidate: RoutePoiCandidate,
    preferred_categories: Sequence[str],
    preference_query: Optional[str],
    semantic_scores: Optional[Mapping[str, float]],
) -> Optional[float]:
    signals = []
    category_score = _category_relevance(candidate.category, preferred_categories)
    if category_score is not None:
        signals.append(category_score)
    intent_score = _intent_relevance(
        candidate.category,
        preferred_categories,
        preference_query,
    )
    if intent_score is not None:
        signals.append(intent_score)
    if semantic_scores is not None:
        signals.append(semantic_scores.get(candidate.poi_id or "", 0.0))
    return max(signals) if signals else None


def _poi_quality(candidate: RoutePoiCandidate) -> tuple[float, str, bool]:
    stars = _finite_number(candidate.community_stars)
    reviews = _finite_number(candidate.review_count)
    if stars is not None and 0.0 <= stars <= 5.0 and reviews is not None and reviews > 0:
        prior_count = max(0.0, float(cfg.BAYES_M))
        posterior = (
            stars * reviews + cfg.ROUTE_POI_RATING_PRIOR_STARS * prior_count
        ) / (reviews + prior_count)
        return min(1.0, max(0.0, posterior / 5.0)), "bayesian_rating", True

    couple_score = _finite_number(candidate.couple_score)
    if couple_score is not None and 0.0 <= couple_score <= 1.0:
        return couple_score, "couple_score", False
    return cfg.ROUTE_POI_NEUTRAL_QUALITY_SCORE, "neutral_prior", False


def _has_text(value: Optional[str]) -> bool:
    return bool(value and value.strip())


def _data_confidence(candidate: RoutePoiCandidate) -> float:
    available = {
        "poi_id": _has_text(candidate.poi_id),
        "name": _has_text(candidate.name),
        "category": _has_text(candidate.category),
        "address": _has_text(candidate.address),
        "district": _has_text(candidate.district),
        "price": any(
            value is not None
            for value in (candidate.price_min, candidate.price_mid, candidate.price_max)
        ),
        "opening_hours": _has_text(candidate.opening_hours),
    }
    weights = cfg.ROUTE_POI_DATA_CONFIDENCE_WEIGHTS
    total_weight = sum(weights.values())
    if total_weight <= 0.0:
        return cfg.ROUTE_POI_NEUTRAL_QUALITY_SCORE
    return sum(
        weight for field, weight in weights.items() if available.get(field, False)
    ) / total_weight


def _proximity_score(candidate: RoutePoiCandidate, radius_meters: float) -> float:
    distance = max(0.0, float(candidate.distance_to_route_meters))
    if radius_meters <= 0.0:
        return 1.0 if distance == 0.0 else 0.0
    normalized_ratio = min(1.0, max(0.0, distance / radius_meters))
    # Quadratic decay: rewards candidates close to the actual route (<=300m
    # maintain high scores ~0.64-1.0), whereas fringe candidates (>1000m)
    # drop towards 0 (~0.0-0.1). This prevents semantic text or high star counts
    # from overriding a major detour penalty.
    return (1.0 - normalized_ratio) ** 2


def _effective_weights(scores: Mapping[str, Optional[float]]) -> dict[str, float]:
    available = {
        signal: weight
        for signal, weight in cfg.ROUTE_POI_RANKING_WEIGHTS.items()
        if scores.get(signal) is not None and weight > 0.0
    }
    total = sum(available.values())
    if total <= 0.0:
        return {}
    return {signal: weight / total for signal, weight in available.items()}


def _static_signals(
    candidate: RoutePoiCandidate,
    request: RoutePoiDiscoveryRequest,
    semantic_scores: Optional[Mapping[str, float]],
    cumulative_lengths: Sequence[float],
    total_length: float,
) -> _StaticSignals:
    progress = _route_progress(candidate, request, cumulative_lengths, total_length)
    quality, quality_source, _ = _poi_quality(candidate)
    category_key = fold(candidate.category) if candidate.category else ""
    return _StaticSignals(
        route_progress=progress,
        route_proximity=_proximity_score(candidate, request.corridor_radius_meters),
        preference_relevance=_preference_relevance(
            candidate,
            request.preferred_categories or [],
            request.preference_query,
            semantic_scores,
        ),
        poi_quality=quality,
        quality_source=quality_source,
        data_confidence=_data_confidence(candidate),
        category_key=category_key,
    )


def _candidate_score(
    static: _StaticSignals,
    previous_progress: Optional[float],
    category_counts: Counter,
) -> tuple[float, dict[str, Optional[float]], dict[str, float]]:
    progression_score = None
    if static.route_progress is not None:
        if previous_progress is None:
            progression_score = 1.0 - static.route_progress
        else:
            progression_score = max(
                0.0,
                1.0 - max(0.0, previous_progress - static.route_progress),
            )
    diversity_score = None
    if category_counts and static.category_key:
        diversity_score = 1.0 / (1 + category_counts[static.category_key])

    scores: dict[str, Optional[float]] = {
        "route_proximity": static.route_proximity,
        "preference_relevance": static.preference_relevance,
        "poi_quality": static.poi_quality,
        "route_progression": progression_score,
        "category_diversity": diversity_score,
        "data_confidence": static.data_confidence,
    }
    weights = _effective_weights(scores)
    final_score = sum(
        scores[signal] * weight
        for signal, weight in weights.items()
        if scores[signal] is not None
    )
    return min(1.0, max(0.0, final_score)), scores, weights


def _reason_tags(
    candidate: RoutePoiCandidate,
    scores: Mapping[str, Optional[float]],
    quality_source: str,
    route_progress: Optional[float],
    previous_progress: Optional[float],
    has_previous_categories: bool,
    preferred_categories: Sequence[str],
    preference_query: Optional[str],
    semantic_scores: Optional[Mapping[str, float]],
) -> list[str]:
    reasons = []
    proximity = scores["route_proximity"]
    if proximity is not None and proximity >= cfg.ROUTE_POI_NEAR_ROUTE_SCORE:
        reasons.append("near_route")
    preference_score = scores["preference_relevance"]
    if preference_score is not None and preference_score > 0.0:
        category_score = _category_relevance(candidate.category, preferred_categories)
        intent_score = _intent_relevance(
            candidate.category,
            preferred_categories,
            preference_query,
        )
        if category_score is not None and category_score > 0.0:
            reasons.append("matches_preferred_category")
        elif intent_score is not None and intent_score > 0.0:
            reasons.append("matches_requested_activity")
        elif semantic_scores is not None:
            reasons.append("matches_preference_query")

    quality_score = scores["poi_quality"]
    if (
        quality_source == "bayesian_rating"
        and quality_score is not None
        and quality_score >= cfg.ROUTE_POI_RATING_HIGH_THRESHOLD_STARS / 5.0
    ):
        reasons.append("high_rated")

    progression = scores["route_progression"]
    if (
        progression is not None
        and previous_progress is not None
        and route_progress is not None
        and route_progress > previous_progress
    ):
        reasons.append("forward_route_progression")
    if scores["category_diversity"] == 1.0 and has_previous_categories:
        reasons.append("alternative_category")
    confidence = scores["data_confidence"]
    if confidence is not None and confidence >= cfg.ROUTE_POI_COMPLETE_DETAILS_SCORE:
        reasons.append("complete_place_details")
    return reasons


def _candidate_sort_key(candidate: RoutePoiCandidate) -> tuple[str, str, float, float]:
    return (
        (candidate.poi_id or "").casefold(),
        fold(candidate.name or ""),
        float(candidate.latitude),
        float(candidate.longitude),
    )


def rank_route_pois(
    candidates: Sequence[RoutePoiCandidate],
    request: RoutePoiDiscoveryRequest,
    semantic_scores: Optional[Mapping[str, float]] = None,
) -> tuple[list[RoutePoiCandidate], RoutePoiRankingMetadata]:
    """Rank valid candidates in a deterministic, forward-aware suggestion sequence."""
    valid_candidates = [
        candidate
        for candidate in candidates
        if _valid_coordinate(candidate.latitude, candidate.longitude)
        and candidate.distance_to_route_meters <= request.corridor_radius_meters
    ]
    skipped_invalid_count = len(candidates) - len(valid_candidates)
    normalized_semantic = _normalized_semantic_scores(valid_candidates, semantic_scores)
    preference_signals = []
    if request.preferred_categories:
        preference_signals.append("preferred_categories")
    if normalized_semantic:
        preference_signals.append("semantic_query")

    cumulative_lengths, total_length = _route_lengths(request)
    remaining = sorted(valid_candidates, key=_candidate_sort_key)
    static_signals = {
        id(candidate): _static_signals(
            candidate,
            request,
            normalized_semantic,
            cumulative_lengths,
            total_length,
        )
        for candidate in valid_candidates
    }
    category_counts: Counter = Counter()
    ranked: list[RoutePoiCandidate] = []
    previous_progress: Optional[float] = None

    while remaining:
        scored = []
        for candidate in remaining:
            static = static_signals[id(candidate)]
            score, breakdown, weights = _candidate_score(
                static,
                previous_progress,
                category_counts,
            )
            scored.append(
                (
                    score,
                    _candidate_sort_key(candidate),
                    candidate,
                    breakdown,
                    weights,
                    static,
                )
            )

        score, _, selected, breakdown, weights, static = min(
            scored,
            key=lambda item: (-item[0], item[1]),
        )
        selected_progress = static.route_progress
        category_key = static.category_key
        reasons = _reason_tags(
            selected,
            breakdown,
            static.quality_source,
            selected_progress,
            previous_progress,
            bool(category_counts),
            request.preferred_categories or [],
            request.preference_query,
            normalized_semantic,
        )
        ranked.append(
            selected.model_copy(
                update={
                    "rank": len(ranked) + 1,
                    "ranking_score": score,
                    "score_breakdown": breakdown,
                    "effective_weights": weights,
                    "quality_source": static.quality_source,
                    "route_progress": selected_progress,
                    "reason_tags": reasons,
                }
            )
        )
        remaining.remove(selected)
        if selected_progress is not None:
            previous_progress = selected_progress
        if category_key:
            category_counts[category_key] += 1

    ranking = RoutePoiRankingMetadata(
        personalization_available=bool(preference_signals),
        preference_signals=preference_signals,
        weights=dict(cfg.ROUTE_POI_RANKING_WEIGHTS),
        skipped_invalid_candidate_count=skipped_invalid_count,
    )
    return ranked, ranking
