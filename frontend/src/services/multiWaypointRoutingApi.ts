import { ApiError, fetchWithAuth } from './apiClient.ts';
import {
  validateRouteItinerarySequence,
  type RouteItineraryDraft,
  type RouteItineraryStop
} from './routeItinerary.ts';
import type { RouteCoordinate } from './routingTypes.ts';
import type {
  MultiWaypointRequestStop,
  MultiWaypointRole,
  MultiWaypointRoutingRequest,
  MultiWaypointRoutingResult
} from './multiWaypointRoutingTypes.ts';

export const MAX_MULTI_WAYPOINTS = 10;
const MULTI_WAYPOINT_ENDPOINT = '/api/v1/routes/multi-waypoint';
const REQUEST_ID_PATTERN = /^[A-Za-z0-9._:-]{1,128}$/;

export class MultiWaypointRoutingApiError extends Error {
  readonly code: string;

  constructor(message: string, code: string) {
    super(message);
    this.name = 'MultiWaypointRoutingApiError';
    this.code = code;
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function isValidRoutingCoordinate(value: unknown): value is RouteCoordinate {
  if (!isRecord(value)) return false;
  return typeof value.latitude === 'number'
    && Number.isFinite(value.latitude)
    && value.latitude >= -90
    && value.latitude <= 90
    && typeof value.longitude === 'number'
    && Number.isFinite(value.longitude)
    && value.longitude >= -180
    && value.longitude <= 180;
}

function sameCoordinate(left: RouteCoordinate, right: RouteCoordinate): boolean {
  return left.latitude === right.latitude && left.longitude === right.longitude;
}

function isValidGeometry(value: unknown): boolean {
  if (!isRecord(value) || value.type !== 'LineString' || !Array.isArray(value.coordinates)) {
    return false;
  }
  return value.coordinates.length >= 2 && value.coordinates.every((position: unknown) =>
    Array.isArray(position)
    && position.length === 2
    && typeof position[0] === 'number'
    && Number.isFinite(position[0])
    && position[0] >= -180
    && position[0] <= 180
    && typeof position[1] === 'number'
    && Number.isFinite(position[1])
    && position[1] >= -90
    && position[1] <= 90
  );
}

function isFiniteNonNegative(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0;
}

function isValidRequestId(value: unknown): value is string {
  return typeof value === 'string' && REQUEST_ID_PATTERN.test(value);
}

function getStopRole(stop: RouteItineraryStop): MultiWaypointRole {
  if (stop.stopType === 'poi') return 'intermediate';
  return stop.stopType;
}

export function createMultiWaypointRoutingRequest(
  draft: RouteItineraryDraft,
  requestId: string
): MultiWaypointRoutingRequest {
  if (!isValidRequestId(requestId)) {
    throw new MultiWaypointRoutingApiError('The route request identity is invalid.', 'INVALID_REQUEST_ID');
  }
  if (
    draft.kind !== 'route-itinerary-draft'
    || !draft.id.trim()
    || draft.validation.status !== 'valid'
    || draft.validation.issues.length > 0
    || !Number.isInteger(draft.selectedPoiCount)
    || draft.selectedPoiCount < 0
  ) {
    throw new MultiWaypointRoutingApiError('The current itinerary draft is invalid.', 'INVALID_DRAFT');
  }

  const sequenceIssues = validateRouteItinerarySequence(draft.stops);
  if (sequenceIssues.length > 0) {
    throw new MultiWaypointRoutingApiError('The current itinerary stop sequence is invalid.', 'INVALID_DRAFT');
  }
  if (draft.stops.length > MAX_MULTI_WAYPOINTS) {
    throw new MultiWaypointRoutingApiError(
      `A route can contain at most ${MAX_MULTI_WAYPOINTS} waypoints.`,
      'TOO_MANY_WAYPOINTS'
    );
  }

  const poiCount = draft.stops.filter((stop) => stop.stopType === 'poi').length;
  if (poiCount !== draft.selectedPoiCount) {
    throw new MultiWaypointRoutingApiError('The current itinerary draft is inconsistent.', 'INVALID_DRAFT');
  }

  const waypoints: MultiWaypointRequestStop[] = draft.stops.map((stop) => {
    if (!isValidRoutingCoordinate(stop.coordinate) || !stop.name.trim()) {
      throw new MultiWaypointRoutingApiError('A waypoint is missing valid route data.', 'INVALID_DRAFT');
    }
    if (
      stop.stopType === 'poi'
      && (!stop.selectionId.trim() || stop.id !== `poi:${stop.selectionId}`)
    ) {
      throw new MultiWaypointRoutingApiError('A selected place has an invalid identity.', 'INVALID_DRAFT');
    }
    return {
      waypoint_id: stop.id,
      role: getStopRole(stop),
      coordinate: {
        latitude: stop.coordinate.latitude,
        longitude: stop.coordinate.longitude
      }
    };
  });

  return { request_id: requestId, waypoints };
}

function isValidRouteResponse(
  value: unknown,
  request: MultiWaypointRoutingRequest
): value is MultiWaypointRoutingResult {
  if (!isRecord(value) || !isRecord(value.provider)) return false;
  if (
    value.request_id !== request.request_id
    || value.status !== 'success'
    || value.provider.name !== 'OSRM'
    || value.provider.profile !== 'driving'
    || !isValidGeometry(value.geometry)
    || !isFiniteNonNegative(value.distance_meters)
    || !isFiniteNonNegative(value.duration_seconds)
    || !Array.isArray(value.waypoints)
    || value.waypoints.length !== request.waypoints.length
    || !Array.isArray(value.legs)
    || value.legs.length !== request.waypoints.length - 1
  ) {
    return false;
  }

  for (let index = 0; index < request.waypoints.length; index += 1) {
    const resolved = value.waypoints[index];
    const submitted = request.waypoints[index];
    if (
      !isRecord(resolved)
      || resolved.waypoint_id !== submitted.waypoint_id
      || resolved.role !== submitted.role
      || resolved.order !== index
      || !isValidRoutingCoordinate(resolved.original_coordinate)
      || !sameCoordinate(resolved.original_coordinate, submitted.coordinate)
    ) {
      return false;
    }
    const hasSnapCoordinate = resolved.snapped_coordinate !== null
      && resolved.snapped_coordinate !== undefined;
    const hasSnapDistance = resolved.snap_distance_meters !== null
      && resolved.snap_distance_meters !== undefined;
    if (hasSnapCoordinate !== hasSnapDistance) return false;
    if (
      hasSnapCoordinate
      && (
        !isValidRoutingCoordinate(resolved.snapped_coordinate)
        || !isFiniteNonNegative(resolved.snap_distance_meters)
      )
    ) {
      return false;
    }
  }

  let totalDistance = 0;
  let totalDuration = 0;
  for (let index = 0; index < request.waypoints.length - 1; index += 1) {
    const leg = value.legs[index];
    if (
      !isRecord(leg)
      || leg.leg_index !== index
      || leg.origin_waypoint_id !== request.waypoints[index]?.waypoint_id
      || leg.destination_waypoint_id !== request.waypoints[index + 1]?.waypoint_id
      || !isValidGeometry(leg.geometry)
      || !isFiniteNonNegative(leg.distance_meters)
      || !isFiniteNonNegative(leg.duration_seconds)
    ) {
      return false;
    }
    totalDistance += leg.distance_meters;
    totalDuration += leg.duration_seconds;
  }

  return Math.abs(value.distance_meters - totalDistance) <= Math.max(0.1, totalDistance * 1e-6)
    && Math.abs(value.duration_seconds - totalDuration) <= Math.max(0.1, totalDuration * 1e-6);
}

export async function calculateMultiWaypointRoute(
  draft: RouteItineraryDraft,
  requestId: string,
  signal?: AbortSignal
): Promise<MultiWaypointRoutingResult> {
  const request = createMultiWaypointRoutingRequest(draft, requestId);
  let response: unknown;
  try {
    response = await fetchWithAuth<unknown>(MULTI_WAYPOINT_ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(request),
      signal
    });
  } catch (error: unknown) {
    if (signal?.aborted) throw error;
    if (error instanceof SyntaxError) {
      throw new MultiWaypointRoutingApiError('The routing gateway returned invalid JSON.', 'INVALID_RESPONSE');
    }
    if (error instanceof ApiError || error instanceof MultiWaypointRoutingApiError) throw error;
    throw new MultiWaypointRoutingApiError('The multi-waypoint route request failed.', 'REQUEST_FAILED');
  }

  if (!isValidRouteResponse(response, request)) {
    throw new MultiWaypointRoutingApiError(
      'The routing gateway returned a malformed or mismatched route.',
      'INVALID_RESPONSE'
    );
  }
  return response;
}
