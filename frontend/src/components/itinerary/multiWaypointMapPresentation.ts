import type { MultiWaypointRoutingState } from '../../services/multiWaypointRoutingLifecycle.ts';
import type { RouteItineraryDraft, RouteItineraryStop } from '../../services/routeItinerary.ts';
import type { RouteCoordinate, RoutingResult } from '../../services/routingTypes.ts';

export type MapRouteSource = 'fallback' | 'multi-waypoint';

export interface MapRoutePresentation {
  source: MapRouteSource;
  route: RoutingResult;
}

function sameCoordinate(left: RouteCoordinate, right: RouteCoordinate): boolean {
  return left.latitude === right.latitude && left.longitude === right.longitude;
}

function isValidCoordinate(value: unknown): value is RouteCoordinate {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false;
  const coordinate = value as Record<string, unknown>;
  return typeof coordinate.latitude === 'number'
    && Number.isFinite(coordinate.latitude)
    && coordinate.latitude >= -90
    && coordinate.latitude <= 90
    && typeof coordinate.longitude === 'number'
    && Number.isFinite(coordinate.longitude)
    && coordinate.longitude >= -180
    && coordinate.longitude <= 180;
}

function isValidGeometry(value: unknown): value is { type: 'LineString'; coordinates: [number, number][] } {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false;
  const geometry = value as Record<string, unknown>;
  return geometry.type === 'LineString'
    && Array.isArray(geometry.coordinates)
    && geometry.coordinates.length >= 2
    && geometry.coordinates.every((position) =>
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

function expectedRole(stop: RouteItineraryStop): 'origin' | 'intermediate' | 'destination' {
  return stop.stopType === 'poi' ? 'intermediate' : stop.stopType;
}

function isCurrentMultiWaypointRoute(
  state: MultiWaypointRoutingState,
  draft: RouteItineraryDraft,
  contextKey: string
): state is Extract<MultiWaypointRoutingState, { status: 'success' }> {
  if (
    state.status !== 'success'
    || draft.validation.status !== 'valid'
    || state.draftId !== draft.id
    || state.contextKey !== contextKey
    || state.result.request_id !== state.requestId
    || !isValidGeometry(state.result.geometry)
    || !Number.isFinite(state.result.distance_meters)
    || state.result.distance_meters < 0
    || !Number.isFinite(state.result.duration_seconds)
    || state.result.duration_seconds < 0
    || state.result.waypoints.length !== draft.stops.length
    || state.result.legs.length !== draft.stops.length - 1
  ) return false;

  for (let index = 0; index < draft.stops.length; index += 1) {
    const stop = draft.stops[index]!;
    const waypoint = state.result.waypoints[index];
    if (
      !waypoint
      || waypoint.waypoint_id !== stop.id
      || waypoint.role !== expectedRole(stop)
      || waypoint.order !== index
      || !isValidCoordinate(waypoint.original_coordinate)
      || !sameCoordinate(waypoint.original_coordinate, stop.coordinate)
    ) return false;
  }

  return state.result.legs.every((leg, index) =>
    leg.leg_index === index
    && leg.origin_waypoint_id === draft.stops[index]?.id
    && leg.destination_waypoint_id === draft.stops[index + 1]?.id
    && isValidGeometry(leg.geometry)
    && Number.isFinite(leg.distance_meters)
    && leg.distance_meters >= 0
    && Number.isFinite(leg.duration_seconds)
    && leg.duration_seconds >= 0
  );
}

/** Chooses one route layer; a stale multi-waypoint result always falls back to A→B. */
export function createMapRoutePresentation(
  fallbackRoute: RoutingResult,
  draft: RouteItineraryDraft,
  multiWaypointState: MultiWaypointRoutingState,
  contextKey: string
): MapRoutePresentation {
  if (!isCurrentMultiWaypointRoute(multiWaypointState, draft, contextKey)) {
    return { source: 'fallback', route: fallbackRoute };
  }

  const origin = draft.stops[0]!.coordinate;
  const destination = draft.stops[draft.stops.length - 1]!.coordinate;
  return {
    source: 'multi-waypoint',
    route: {
      origin: { latitude: origin.latitude, longitude: origin.longitude },
      destination: { latitude: destination.latitude, longitude: destination.longitude },
      geometry: multiWaypointState.result.geometry,
      distance_meters: multiWaypointState.result.distance_meters,
      duration_seconds: multiWaypointState.result.duration_seconds,
      provider: multiWaypointState.result.provider
    }
  };
}
