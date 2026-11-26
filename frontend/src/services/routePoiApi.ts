import { ApiError, fetchWithAuth } from './apiClient.ts';
import type {
  RoutePoiCandidate,
  RoutePoiDiscoveryRequest,
  RoutePoiDiscoveryResponse,
  RoutePoiRankingMetadata
} from './routePoiTypes.ts';

const ROUTE_POI_ENDPOINT = '/api/v1/route-pois';
const MAX_CORRIDOR_RADIUS_METERS = 50_000;

export class RoutePoiApiError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(message: string, status: number, code: string) {
    super(message);
    this.name = 'RoutePoiApiError';
    this.status = status;
    this.code = code;
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isCoordinatePosition(value: unknown): value is [number, number] {
  return (
    Array.isArray(value) &&
    value.length === 2 &&
    typeof value[0] === 'number' &&
    Number.isFinite(value[0]) &&
    value[0] >= -180 &&
    value[0] <= 180 &&
    typeof value[1] === 'number' &&
    Number.isFinite(value[1]) &&
    value[1] >= -90 &&
    value[1] <= 90
  );
}

function isOptionalStringArray(value: unknown): boolean {
  return value === undefined || value === null ||
    (Array.isArray(value) && value.every((item) => typeof item === 'string'));
}

function isOptionalString(value: unknown): boolean {
  return value === undefined || value === null || typeof value === 'string';
}

function isOptionalNonEmptyString(value: unknown): boolean {
  return value === undefined || value === null ||
    (typeof value === 'string' && value.trim().length > 0);
}

function isOptionalNumber(
  value: unknown,
  minimum: number,
  maximum: number,
  integer = false
): boolean {
  return value === undefined || value === null || (
    typeof value === 'number' &&
    Number.isFinite(value) &&
    value >= minimum &&
    value <= maximum &&
    (!integer || Number.isSafeInteger(value))
  );
}

function isNumberRecord(value: unknown, nullable: boolean): boolean {
  return isRecord(value) && Object.values(value).every((item) =>
    (nullable && item === null) ||
    (typeof item === 'number' && Number.isFinite(item) && item >= 0 && item <= 1)
  );
}

export function isValidRoutePoiDiscoveryRequest(
  value: unknown
): value is RoutePoiDiscoveryRequest {
  if (!isRecord(value) || !isRecord(value.geometry)) return false;

  const { geometry } = value;
  if (
    geometry.type !== 'LineString' ||
    !Array.isArray(geometry.coordinates) ||
    geometry.coordinates.length < 2 ||
    !geometry.coordinates.every(isCoordinatePosition)
  ) {
    return false;
  }

  const radius = value.corridor_radius_meters;
  const preferenceQuery = value.preference_query;
  const limit = value.limit;
  return (
    (radius === undefined ||
      (typeof radius === 'number' &&
        Number.isFinite(radius) &&
        radius >= 0 &&
        radius <= MAX_CORRIDOR_RADIUS_METERS)) &&
    isOptionalStringArray(value.categories) &&
    isOptionalStringArray(value.preferred_categories) &&
    (limit === undefined || (typeof limit === 'number' && Number.isSafeInteger(limit) && limit >= 1 && limit <= 500)) &&
    (preferenceQuery === undefined ||
      preferenceQuery === null ||
      (typeof preferenceQuery === 'string' && Array.from(preferenceQuery).length <= 300))
  );
}

function isRoutePoiCandidate(value: unknown): value is RoutePoiCandidate {
  if (!isRecord(value)) return false;

  const qualitySource = value.quality_source;
  return (
    isOptionalString(value.source_provider) &&
    (value.osm_id === undefined || value.osm_id === null ||
      (typeof value.osm_id === 'number' && Number.isSafeInteger(value.osm_id) && value.osm_id >= 1)) &&
    (value.osm_type === undefined || value.osm_type === null ||
      value.osm_type === 'node' || value.osm_type === 'way' || value.osm_type === 'relation') &&
    typeof value.latitude === 'number' &&
    Number.isFinite(value.latitude) &&
    value.latitude >= -90 &&
    value.latitude <= 90 &&
    typeof value.longitude === 'number' &&
    Number.isFinite(value.longitude) &&
    value.longitude >= -180 &&
    value.longitude <= 180 &&
    typeof value.distance_to_route_meters === 'number' &&
    Number.isFinite(value.distance_to_route_meters) &&
    value.distance_to_route_meters >= 0 &&
    isCoordinatePosition(value.nearest_route_coordinate) &&
    typeof value.nearest_segment_index === 'number' &&
    Number.isSafeInteger(value.nearest_segment_index) &&
    value.nearest_segment_index >= 0 &&
    isOptionalNonEmptyString(value.poi_id) &&
    isOptionalNonEmptyString(value.name) &&
    isOptionalString(value.category) &&
    isOptionalString(value.address) &&
    isOptionalString(value.district) &&
    isOptionalNumber(value.price_min, Number.NEGATIVE_INFINITY, Number.POSITIVE_INFINITY, true) &&
    isOptionalNumber(value.price_max, Number.NEGATIVE_INFINITY, Number.POSITIVE_INFINITY, true) &&
    isOptionalNumber(value.price_mid, Number.NEGATIVE_INFINITY, Number.POSITIVE_INFINITY, true) &&
    isOptionalNumber(value.community_stars, Number.NEGATIVE_INFINITY, Number.POSITIVE_INFINITY) &&
    isOptionalNumber(value.review_count, Number.NEGATIVE_INFINITY, Number.POSITIVE_INFINITY, true) &&
    isOptionalNumber(value.couple_score, 0, 1) &&
    isOptionalString(value.opening_hours) &&
    isOptionalNumber(value.rank, 1, Number.MAX_SAFE_INTEGER, true) &&
    isOptionalNumber(value.ranking_score, 0, 1) &&
    (value.score_breakdown === undefined || isNumberRecord(value.score_breakdown, true)) &&
    (value.effective_weights === undefined || isNumberRecord(value.effective_weights, false)) &&
    (qualitySource === undefined ||
      qualitySource === null ||
      qualitySource === 'bayesian_rating' ||
      qualitySource === 'couple_score' ||
      qualitySource === 'neutral_prior') &&
    isOptionalNumber(value.route_progress, 0, 1) &&
    (value.reason_tags === undefined ||
      (Array.isArray(value.reason_tags) &&
        value.reason_tags.every((tag) => typeof tag === 'string')))
  );
}

function isRoutePoiRankingMetadata(value: unknown): value is RoutePoiRankingMetadata {
  if (!isRecord(value)) return false;

  return (
    (value.method === undefined || value.method === 'weighted_route_suitability_v1') &&
    (value.personalization_available === undefined ||
      typeof value.personalization_available === 'boolean') &&
    (value.preference_signals === undefined ||
      (Array.isArray(value.preference_signals) &&
        value.preference_signals.every((signal) => typeof signal === 'string'))) &&
    (value.weights === undefined || isNumberRecord(value.weights, false)) &&
    (value.distance_measure === undefined ||
      value.distance_measure === 'straight_line_to_route') &&
    (value.skipped_invalid_candidate_count === undefined ||
      (typeof value.skipped_invalid_candidate_count === 'number' &&
        Number.isSafeInteger(value.skipped_invalid_candidate_count) &&
        value.skipped_invalid_candidate_count >= 0))
  );
}

export function isValidRoutePoiDiscoveryResponse(
  value: unknown
): value is RoutePoiDiscoveryResponse {
  if (
    !isRecord(value) ||
    !Array.isArray(value.candidates) ||
    !value.candidates.every(isRoutePoiCandidate) ||
    typeof value.candidate_count !== 'number' ||
    !Number.isSafeInteger(value.candidate_count) ||
    value.candidate_count < 0 ||
    value.candidate_count !== value.candidates.length ||
    typeof value.corridor_radius_meters !== 'number' ||
    !Number.isFinite(value.corridor_radius_meters) ||
    value.corridor_radius_meters < 0 ||
    value.corridor_radius_meters > MAX_CORRIDOR_RADIUS_METERS
  ) {
    return false;
  }

  return value.ranking === undefined ||
    value.ranking === null ||
    isRoutePoiRankingMetadata(value.ranking);
}

export function parseRoutePoiDiscoveryResponse(value: unknown): RoutePoiDiscoveryResponse {
  if (!isValidRoutePoiDiscoveryResponse(value)) {
    throw new RoutePoiApiError(
      'Route-POI API returned a malformed or invalid response.',
      502,
      'INVALID_RESPONSE'
    );
  }
  return value;
}

function createRequestPayload(request: RoutePoiDiscoveryRequest): RoutePoiDiscoveryRequest {
  const payload: RoutePoiDiscoveryRequest = {
    geometry: {
      type: 'LineString',
      coordinates: request.geometry.coordinates.map(([longitude, latitude]) => [
        longitude,
        latitude
      ])
    }
  };

  if (request.corridor_radius_meters !== undefined) {
    payload.corridor_radius_meters = request.corridor_radius_meters;
  }
  if (request.categories !== undefined) payload.categories = request.categories;
  if (request.preferred_categories !== undefined) {
    payload.preferred_categories = request.preferred_categories;
  }
  if (request.preference_query !== undefined) {
    payload.preference_query = request.preference_query;
  }
  if (request.limit !== undefined) payload.limit = request.limit;

  return payload;
}

function mapApiError(error: ApiError): RoutePoiApiError {
  if (error.status === 422) {
    return new RoutePoiApiError(
      'The backend rejected the Route-POI request (422).',
      error.status,
      'REQUEST_REJECTED'
    );
  }
  if (error.status === 503) {
    return new RoutePoiApiError(
      'Route-POI discovery is currently unavailable (503).',
      error.status,
      'SERVICE_UNAVAILABLE'
    );
  }
  if (error.status === 504) {
    return new RoutePoiApiError(
      'Route-POI discovery timed out (504).',
      error.status,
      'REQUEST_TIMEOUT'
    );
  }
  if (error.status === 0) {
    return new RoutePoiApiError(
      'Could not connect to Route-POI discovery. Check the backend connection.',
      error.status,
      error.errorCode || 'NETWORK_ERROR'
    );
  }
  return new RoutePoiApiError(
    `Route-POI request failed (${error.status}).`,
    error.status,
    error.errorCode || 'API_ERROR'
  );
}

export async function discoverRoutePois(
  request: RoutePoiDiscoveryRequest,
  signal?: AbortSignal
): Promise<RoutePoiDiscoveryResponse> {
  if (!isValidRoutePoiDiscoveryRequest(request)) {
    throw new RoutePoiApiError(
      'Route-POI request contains invalid geometry or unsupported parameter values.',
      400,
      'INVALID_REQUEST'
    );
  }
  if (signal?.aborted) {
    throw new RoutePoiApiError('Route-POI request was cancelled.', 0, 'ABORTED');
  }

  let response: unknown;
  try {
    response = await fetchWithAuth<unknown>(ROUTE_POI_ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(createRequestPayload(request)),
      signal
    });
  } catch (error: unknown) {
    if (signal?.aborted) throw error;
    if (error instanceof SyntaxError) {
      throw new RoutePoiApiError(
        'Route-POI API returned invalid JSON.',
        502,
        'INVALID_RESPONSE'
      );
    }
    if (error instanceof ApiError) throw mapApiError(error);
    throw new RoutePoiApiError(
      'Route-POI request failed unexpectedly.',
      0,
      'NETWORK_ERROR'
    );
  }

  if (signal?.aborted) {
    throw new RoutePoiApiError('Route-POI request was cancelled.', 0, 'ABORTED');
  }
  return parseRoutePoiDiscoveryResponse(response);
}
