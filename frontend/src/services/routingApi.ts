import { ApiError, fetchWithAuth } from './apiClient';
import { RouteCoordinate, RoutingRequest, RoutingResult } from './routingTypes';

export class RoutingApiError extends Error {
  code: string;

  constructor(message: string, code: string) {
    super(message);
    this.name = 'RoutingApiError';
    this.code = code;
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function isValidRouteCoordinate(value: unknown): value is RouteCoordinate {
  if (!isRecord(value)) return false;
  const { latitude, longitude } = value;
  return (
    typeof latitude === 'number' &&
    Number.isFinite(latitude) &&
    latitude >= -90 &&
    latitude <= 90 &&
    typeof longitude === 'number' &&
    Number.isFinite(longitude) &&
    longitude >= -180 &&
    longitude <= 180
  );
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

function isRoutingResult(value: unknown): value is RoutingResult {
  if (!isRecord(value) || !isRecord(value.geometry) || !isRecord(value.provider)) {
    return false;
  }

  const geometry = value.geometry;
  const provider = value.provider;
  return (
    isValidRouteCoordinate(value.origin) &&
    isValidRouteCoordinate(value.destination) &&
    typeof value.distance_meters === 'number' &&
    Number.isFinite(value.distance_meters) &&
    value.distance_meters >= 0 &&
    typeof value.duration_seconds === 'number' &&
    Number.isFinite(value.duration_seconds) &&
    value.duration_seconds >= 0 &&
    geometry.type === 'LineString' &&
    Array.isArray(geometry.coordinates) &&
    geometry.coordinates.length >= 2 &&
    geometry.coordinates.every(isCoordinatePosition) &&
    provider.name === 'OSRM' &&
    provider.profile === 'driving'
  );
}

function getProxyEndpoint(): string {
  // Configure only after verifying the Spring Boot proxy; never target FastAPI from the browser.
  const endpoint = import.meta.env.VITE_ROUTING_PROXY_ENDPOINT?.trim();
  if (!endpoint) {
    throw new RoutingApiError(
      'Route calculation is pending verification of the backend proxy endpoint.',
      'ROUTING_PROXY_NOT_CONFIGURED'
    );
  }
  if (!endpoint.startsWith('/api/')) {
    throw new RoutingApiError(
      'The routing proxy endpoint must be a same-origin /api route.',
      'INVALID_ROUTING_PROXY_ENDPOINT'
    );
  }
  return endpoint;
}

function sameCoordinate(left: RouteCoordinate, right: RouteCoordinate): boolean {
  return left.latitude === right.latitude && left.longitude === right.longitude;
}

export async function calculateRoute(
  request: RoutingRequest,
  signal?: AbortSignal
): Promise<RoutingResult> {
  if (!isValidRouteCoordinate(request.origin) || !isValidRouteCoordinate(request.destination)) {
    throw new RoutingApiError('Both route endpoints must contain valid coordinates.', 'INVALID_COORDINATES');
  }

  const endpoint = getProxyEndpoint();
  let response: unknown;
  try {
    response = await fetchWithAuth<unknown>(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(request),
      signal
    });
  } catch (error: unknown) {
    if (error instanceof SyntaxError) {
      throw new RoutingApiError('The routing proxy returned invalid JSON.', 'INVALID_RESPONSE');
    }
    if (error instanceof ApiError || error instanceof RoutingApiError) {
      throw error;
    }
    throw new RoutingApiError('The routing request failed unexpectedly.', 'ROUTING_REQUEST_FAILED');
  }

  if (!isRoutingResult(response)) {
    throw new RoutingApiError('The routing proxy returned an invalid route response.', 'INVALID_RESPONSE');
  }
  if (!sameCoordinate(response.origin, request.origin) || !sameCoordinate(response.destination, request.destination)) {
    throw new RoutingApiError('The routing response endpoints do not match the requested locations.', 'ROUTE_ENDPOINT_MISMATCH');
  }

  return response;
}
