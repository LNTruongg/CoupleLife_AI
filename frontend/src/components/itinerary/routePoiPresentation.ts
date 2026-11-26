import type { RoutePoiCandidate } from '../../services/routePoiTypes.ts';
import type { RoutingResult } from '../../services/routingTypes.ts';
import {
  createRoutePoiCandidateSelectionIds,
  createRoutePoiMarkerKey
} from '../../services/routePoiSelection.ts';

export interface RoutePoiDisplayItem {
  key: string;
  selectionId: string | null;
  markerKey: string;
  candidate: RoutePoiCandidate;
  rank: number;
}

export interface RoutePoiScoreSignal {
  key: string;
  label: string;
  value: number | null;
}

const REASON_LABELS: Record<string, string> = {
  near_route: 'Close to the route',
  matches_preferred_category: 'Matches a preferred category',
  matches_preference_query: 'Matches your preferences',
  high_rated: 'Highly rated',
  forward_route_progression: 'Further along the route',
  alternative_category: 'Adds category variety',
  complete_place_details: 'Place details are available'
};

const SCORE_LABELS: Record<string, string> = {
  route_proximity: 'Route proximity',
  preference_relevance: 'Preference match',
  poi_quality: 'Place quality',
  route_progression: 'Route progression',
  category_diversity: 'Category variety',
  data_confidence: 'Data confidence'
};

export function hasValidRoutePoiCoordinates(
  candidate: Pick<RoutePoiCandidate, 'latitude' | 'longitude'>
): boolean {
  return Number.isFinite(candidate.latitude)
    && candidate.latitude >= -90
    && candidate.latitude <= 90
    && Number.isFinite(candidate.longitude)
    && candidate.longitude >= -180
    && candidate.longitude <= 180;
}

/** Venue markers use the venue coordinates, never an OSRM snapping position. */
export function getRoutePoiMarkerLatLng(
  candidate: Pick<RoutePoiCandidate, 'latitude' | 'longitude'>
): [number, number] | null {
  return hasValidRoutePoiCoordinates(candidate)
    ? [candidate.latitude, candidate.longitude]
    : null;
}

export function getRoutePolylineLatLngs(route: RoutingResult): [number, number][] | null {
  const coordinates: unknown = route.geometry?.coordinates;
  if (
    !Array.isArray(coordinates)
    || coordinates.length < 2
    || !coordinates.every((coordinate) => {
      if (!Array.isArray(coordinate) || coordinate.length !== 2) return false;
      const [longitude, latitude] = coordinate;
      return typeof longitude === 'number'
        && typeof latitude === 'number'
        && Number.isFinite(longitude)
        && longitude >= -180
        && longitude <= 180
        && Number.isFinite(latitude)
        && latitude >= -90
        && latitude <= 90;
    })
    || !Number.isFinite(route.origin.latitude)
    || route.origin.latitude < -90
    || route.origin.latitude > 90
    || !Number.isFinite(route.origin.longitude)
    || route.origin.longitude < -180
    || route.origin.longitude > 180
    || !Number.isFinite(route.destination.latitude)
    || route.destination.latitude < -90
    || route.destination.latitude > 90
    || !Number.isFinite(route.destination.longitude)
    || route.destination.longitude < -180
    || route.destination.longitude > 180
  ) {
    return null;
  }

  return coordinates.map(([longitude, latitude]) => [latitude, longitude]);
}

export function createRoutePoiDisplayItems(
  candidates: readonly RoutePoiCandidate[]
): RoutePoiDisplayItem[] {
  const selectionIds = createRoutePoiCandidateSelectionIds(candidates);
  const cardOccurrences = new Map<string, number>();
  return candidates.map((candidate, index) => {
    const selectionId = selectionIds[index];
    const markerKey = createRoutePoiMarkerKey(candidate) ?? `invalid:${index}`;
    // Keep exact duplicate rows visible and ranked while assigning one logical stop identity.
    const occurrence = selectionId ? cardOccurrences.get(selectionId) ?? 0 : 0;
    if (selectionId) cardOccurrences.set(selectionId, occurrence + 1);

    return {
      key: selectionId ? `${selectionId}:card:${occurrence}` : `invalid:${index}`,
      selectionId,
      markerKey,
      candidate,
      rank: candidate.rank ?? index + 1
    };
  });
}

export function createRoutePoiMapItems(
  items: readonly RoutePoiDisplayItem[]
): RoutePoiDisplayItem[] {
  const seen = new Set<string>();
  return items.filter((item) => {
    if (
      item.selectionId === null
      || !hasValidRoutePoiCoordinates(item.candidate)
      || seen.has(item.markerKey)
    ) {
      return false;
    }
    seen.add(item.markerKey);
    return true;
  });
}

/** Derives every selected map marker from the current itinerary stop sequence. */
export function createSelectedRoutePoiMarkerKeys(
  items: readonly RoutePoiDisplayItem[],
  selectedSelectionIds: ReadonlySet<string>
): Set<string> {
  return new Set(
    items
      .filter((item) => item.selectionId !== null && selectedSelectionIds.has(item.selectionId))
      .map((item) => item.markerKey)
  );
}

export function getRoutePoiEndpointLabel(
  candidate: Pick<RoutePoiCandidate, 'latitude' | 'longitude'>,
  route: RoutingResult
): 'A' | 'B' | null {
  if (!hasValidRoutePoiCoordinates(candidate)) return null;
  if (
    candidate.latitude === route.origin.latitude
    && candidate.longitude === route.origin.longitude
  ) {
    return 'A';
  }
  if (
    candidate.latitude === route.destination.latitude
    && candidate.longitude === route.destination.longitude
  ) {
    return 'B';
  }
  return null;
}

export function getRoutePoiReasonLabels(candidate: RoutePoiCandidate): string[] {
  return Array.from(new Set(
    (candidate.reason_tags ?? [])
      .filter((reason) => Object.prototype.hasOwnProperty.call(REASON_LABELS, reason))
      .map((reason) => REASON_LABELS[reason])
  ));
}

export function getRoutePoiScoreSignals(candidate: RoutePoiCandidate): RoutePoiScoreSignal[] {
  if (!candidate.score_breakdown) return [];

  return Object.entries(SCORE_LABELS)
    .filter(([key]) => Object.prototype.hasOwnProperty.call(candidate.score_breakdown, key))
    .map(([key, label]) => {
      const value = candidate.score_breakdown?.[key];
      return {
        key,
        label,
        value: typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 1
          ? value
          : null
      };
    });
}

export function formatRoutePoiPrice(candidate: RoutePoiCandidate): string | null {
  const priceMin = candidate.price_min;
  const priceMax = candidate.price_max;
  const priceMid = candidate.price_mid;
  const isValidPrice = (value: number | null | undefined): value is number =>
    typeof value === 'number' && Number.isFinite(value) && value >= 0;

  if (isValidPrice(priceMin) && isValidPrice(priceMax) && priceMax >= priceMin) {
    if (priceMin === priceMax) return `${priceMin.toLocaleString('vi-VN')} đ/người`;
    return `${priceMin.toLocaleString('vi-VN')}–${priceMax.toLocaleString('vi-VN')} đ/người`;
  }
  if (isValidPrice(priceMid)) return `~${priceMid.toLocaleString('vi-VN')} đ/người`;
  if (isValidPrice(priceMin)) return `Từ ${priceMin.toLocaleString('vi-VN')} đ/người`;
  if (isValidPrice(priceMax)) return `Đến ${priceMax.toLocaleString('vi-VN')} đ/người`;
  return null;
}

export function formatRoutePoiDistance(meters: number): string | null {
  if (!Number.isFinite(meters) || meters < 0) return null;
  const distance = meters < 10
    ? meters.toLocaleString('vi-VN', { maximumFractionDigits: 1 })
    : Math.round(meters).toLocaleString('vi-VN');
  return `${distance} m from route`;
}

export function formatRoutePoiProgress(progress: number | null | undefined): string | null {
  if (typeof progress !== 'number' || !Number.isFinite(progress) || progress < 0 || progress > 1) {
    return null;
  }
  return `${Math.round(progress * 100)}% along the route`;
}
