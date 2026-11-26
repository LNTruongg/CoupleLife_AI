import { discoverRoutePois } from './routePoiApi.ts';
import type { RoutePoiDiscoveryRequest, RoutePoiDiscoveryResponse } from './routePoiTypes.ts';
import type { RoutingResult } from './routingTypes.ts';
import {
  getResolvedTripLocations,
  isValidLocationCoordinates
} from '../components/itinerary/locationResolution.ts';
import type { TripLocationSelection } from '../components/itinerary/locationResolution.ts';

export type RoutePoiDiscoveryState =
  | { status: 'idle' }
  | { status: 'loading'; requestKey: string }
  | { status: 'success'; requestKey: string; response: RoutePoiDiscoveryResponse }
  | { status: 'empty'; requestKey: string; response: RoutePoiDiscoveryResponse }
  | { status: 'error'; requestKey: string; message: string };

type DiscoverRoutePois = typeof discoverRoutePois;

export function createRoutePoiDiscoveryRequestKey(
  routeRequestKey: string,
  request: RoutePoiDiscoveryRequest
): string {
  return JSON.stringify([
    routeRequestKey,
    request.geometry,
    request.preference_query ?? null
  ]);
}

function sameCoordinate(
  left: { latitude: number; longitude: number },
  right: { latitude: number; longitude: number }
): boolean {
  return left.latitude === right.latitude && left.longitude === right.longitude;
}

export function createRoutePoiDiscoveryRequest(
  route: RoutingResult,
  origin: TripLocationSelection,
  destination: TripLocationSelection,
  preferences: readonly string[],
  additionalInstructions: string
): RoutePoiDiscoveryRequest | null {
  const resolvedLocations = getResolvedTripLocations(origin, destination);
  if (
    !resolvedLocations ||
    !isValidLocationCoordinates(route.origin) ||
    !isValidLocationCoordinates(route.destination) ||
    !sameCoordinate(route.origin, resolvedLocations.origin) ||
    !sameCoordinate(route.destination, resolvedLocations.destination)
  ) {
    return null;
  }

  const preferenceQuery = [
    ...preferences.map((preference) => preference.trim()).filter(Boolean),
    additionalInstructions.trim()
  ].filter(Boolean).join('. ');

  return {
    geometry: route.geometry,
    limit: 50,
    ...(preferenceQuery ? { preference_query: preferenceQuery } : {})
  };
}

export class RoutePoiDiscoveryController {
  private currentRequest: {
    requestKey: string;
    controller: AbortController;
  } | null = null;
  private readonly onStateChange: (state: RoutePoiDiscoveryState) => void;
  private readonly discover: DiscoverRoutePois;

  constructor(
    onStateChange: (state: RoutePoiDiscoveryState) => void,
    discover: DiscoverRoutePois = discoverRoutePois
  ) {
    this.onStateChange = onStateChange;
    this.discover = discover;
  }

  start(requestKey: string, request: RoutePoiDiscoveryRequest): void {
    if (this.currentRequest?.requestKey === requestKey) return;

    this.cancel();
    const controller = new AbortController();
    this.currentRequest = { requestKey, controller };
    this.onStateChange({ status: 'loading', requestKey });

    let discovery: Promise<RoutePoiDiscoveryResponse>;
    try {
      discovery = this.discover(request, controller.signal);
    } catch (error: unknown) {
      discovery = Promise.reject(error);
    }

    void discovery
      .then((response) => {
        if (this.currentRequest?.controller !== controller) return;
        this.onStateChange({
          status: response.candidates.length === 0 ? 'empty' : 'success',
          requestKey,
          response
        });
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted || this.currentRequest?.controller !== controller) return;
        this.onStateChange({
          status: 'error',
          requestKey,
          message: error instanceof Error
            ? error.message
            : 'Route-POI discovery failed unexpectedly.'
        });
      })
      .finally(() => {
        if (this.currentRequest?.controller === controller) {
          this.currentRequest = null;
        }
      });
  }

  cancel(): void {
    const currentRequest = this.currentRequest;
    this.currentRequest = null;
    currentRequest?.controller.abort();
  }

  dispose(): void {
    this.cancel();
  }
}
