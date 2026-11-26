import {
  createRoutePoiCandidateSelectionIds,
  isSelectableRoutePoiCandidate,
  type RoutePoiSelectionState
} from './routePoiSelection.ts';
import type { RoutePoiCandidate, RoutePoiDiscoveryResponse } from './routePoiTypes.ts';
import type { RoutePoiDiscoveryState } from './routePoiLifecycle.ts';
import type { RouteCoordinate, RoutingResult } from './routingTypes.ts';
import {
  isValidLocationItem,
  type TripLocationSelection
} from '../components/itinerary/locationResolution.ts';
import type { LocationItem } from '../data/hcmLocations.ts';

export type RouteItineraryStop =
  | RouteItineraryEndpointStop
  | RouteItineraryPoiStop;

export interface RouteItineraryEndpointStop {
  id: 'origin' | 'destination';
  stopType: 'origin' | 'destination';
  coordinate: RouteCoordinate;
  name: string;
  itineraryOrder: number;
}

export interface RouteItineraryPoiStop {
  id: string;
  stopType: 'poi';
  coordinate: RouteCoordinate;
  name: string;
  category: string | null;
  address: string | null;
  sourcePoiId: string | null;
  selectionId: string;
  selectionOrder: number;
  itineraryOrder: number;
}

export type RouteItineraryIssueCode =
  | 'ORIGIN_UNRESOLVED'
  | 'ORIGIN_INVALID'
  | 'DESTINATION_UNRESOLVED'
  | 'DESTINATION_INVALID'
  | 'ROUTE_UNAVAILABLE'
  | 'ROUTE_IDENTITY_MISMATCH'
  | 'ROUTE_ENDPOINT_MISMATCH'
  | 'INVALID_ROUTE_GEOMETRY'
  | 'DISCOVERY_NOT_READY'
  | 'DISCOVERY_KEY_MISMATCH'
  | 'INVALID_DISCOVERY_RESPONSE'
  | 'INVALID_CANDIDATE'
  | 'INVALID_SELECTION_STATE'
  | 'INVALID_SELECTION_ID'
  | 'SELECTION_NOT_CURRENT'
  | 'DUPLICATE_STOP_ID'
  | 'INVALID_STOP_SEQUENCE'
  | 'INVALID_STOP_ORDER'
  | 'INVALID_STOP';

export interface RouteItineraryIssue {
  code: RouteItineraryIssueCode;
  message: string;
}

export interface RouteItineraryDraft {
  kind: 'route-itinerary-draft';
  id: string;
  stops: readonly RouteItineraryStop[];
  selectedPoiCount: number;
  validation: {
    status: 'valid' | 'invalid';
    issues: readonly RouteItineraryIssue[];
  };
}

export interface RouteItineraryDraftInput {
  origin: TripLocationSelection;
  destination: TripLocationSelection;
  route: RoutingResult | null;
  routeRequestKey: string | null;
  expectedDiscoveryRequestKey: string | null;
  discovery: RoutePoiDiscoveryState;
  selection: RoutePoiSelectionState;
}

const issueMessages: Record<RouteItineraryIssueCode, string> = {
  ORIGIN_UNRESOLVED: 'Select a valid origin A before building the itinerary draft.',
  ORIGIN_INVALID: 'Origin A is missing required location details or valid coordinates.',
  DESTINATION_UNRESOLVED: 'Select a valid destination B before building the itinerary draft.',
  DESTINATION_INVALID: 'Destination B is missing required location details or valid coordinates.',
  ROUTE_UNAVAILABLE: 'The current A-to-B route is not available.',
  ROUTE_IDENTITY_MISMATCH: 'The route does not belong to the current endpoint selections.',
  ROUTE_ENDPOINT_MISMATCH: 'The route endpoints do not match the current locations.',
  INVALID_ROUTE_GEOMETRY: 'The current route geometry is invalid.',
  DISCOVERY_NOT_READY: 'Current route-place discovery results are not ready.',
  DISCOVERY_KEY_MISMATCH: 'The discovery results do not match the current route and preferences.',
  INVALID_DISCOVERY_RESPONSE: 'The current route-place results are malformed.',
  INVALID_CANDIDATE: 'A route-place result contains invalid stop data.',
  INVALID_SELECTION_STATE: 'The selected stops do not match the current route-place results.',
  INVALID_SELECTION_ID: 'A selected stop has an invalid identity.',
  SELECTION_NOT_CURRENT: 'A selected stop is no longer present in the current results.',
  DUPLICATE_STOP_ID: 'The itinerary contains duplicate stop identities.',
  INVALID_STOP_SEQUENCE: 'The itinerary must start at A, include POI stops, and end at B.',
  INVALID_STOP_ORDER: 'The itinerary stop order is invalid.',
  INVALID_STOP: 'A stop is missing required identity, display, or coordinate data.'
};

function createIssue(code: RouteItineraryIssueCode): RouteItineraryIssue {
  return { code, message: issueMessages[code] };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function sameCoordinate(left: RouteCoordinate, right: RouteCoordinate): boolean {
  return left.latitude === right.latitude && left.longitude === right.longitude;
}

function isValidRouteCoordinate(value: unknown): value is RouteCoordinate {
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

function getRouteRequestKey(origin: RouteCoordinate, destination: RouteCoordinate): string {
  return JSON.stringify([
    origin.latitude,
    origin.longitude,
    destination.latitude,
    destination.longitude
  ]);
}

function isValidRouteGeometry(route: RoutingResult): boolean {
  const coordinates: unknown = route.geometry?.coordinates;
  return route.geometry?.type === 'LineString'
    && Array.isArray(coordinates)
    && coordinates.length >= 2
    && coordinates.every((coordinate) =>
      Array.isArray(coordinate)
      && coordinate.length === 2
      && isValidRouteCoordinate({ longitude: coordinate[0], latitude: coordinate[1] })
    );
}

function getSelectedLocation(selection: unknown): LocationItem | null {
  if (!isRecord(selection) || selection.status !== 'selected') return null;
  return isValidLocationItem(selection.selectedLocation)
    ? selection.selectedLocation
    : null;
}

function endpointCoordinate(selection: unknown): RouteCoordinate | null {
  const location = getSelectedLocation(selection);
  return location
    ? { latitude: location.latitude, longitude: location.longitude }
    : null;
}

function endpointIdentity(selection: unknown): unknown {
  const coordinate = endpointCoordinate(selection);
  return coordinate
    ? [coordinate.latitude, coordinate.longitude]
    : [isRecord(selection) ? selection.status : 'missing', null];
}

function createDraftId(
  origin: unknown,
  destination: unknown,
  selection: unknown
): string {
  const selectedIds: unknown = isRecord(selection) && Array.isArray(selection.selectedIds)
    ? selection.selectedIds.map((id) => typeof id === 'string' ? id : null)
    : null;
  return `route-itinerary:${JSON.stringify([
    endpointIdentity(origin),
    selectedIds,
    endpointIdentity(destination)
  ])}`;
}

function invalidDraft(
  id: string,
  issues: readonly RouteItineraryIssue[]
): RouteItineraryDraft {
  return {
    kind: 'route-itinerary-draft',
    id,
    stops: [],
    selectedPoiCount: 0,
    validation: { status: 'invalid', issues }
  };
}

function validateDiscovery(
  discovery: RoutePoiDiscoveryState,
  expectedDiscoveryRequestKey: string | null,
  routeRequestKey: string,
  route: RoutingResult
): { response: RoutePoiDiscoveryResponse | null; issues: RouteItineraryIssue[] } {
  if (
    !isRecord(discovery)
    || (discovery.status !== 'success' && discovery.status !== 'empty')
  ) {
    return { response: null, issues: [createIssue('DISCOVERY_NOT_READY')] };
  }
  if (
    !expectedDiscoveryRequestKey
    || discovery.requestKey !== expectedDiscoveryRequestKey
  ) {
    return { response: null, issues: [createIssue('DISCOVERY_KEY_MISMATCH')] };
  }

  const response: unknown = discovery.response;
  if (
    !isRecord(response)
    || !Array.isArray(response.candidates)
    || typeof response.candidate_count !== 'number'
    || !Number.isSafeInteger(response.candidate_count)
    || response.candidate_count !== response.candidates.length
    || typeof response.corridor_radius_meters !== 'number'
    || !Number.isFinite(response.corridor_radius_meters)
    || response.corridor_radius_meters < 0
    || (discovery.status === 'empty' && response.candidates.length !== 0)
    || (discovery.status === 'success' && response.candidates.length === 0)
  ) {
    return { response: null, issues: [createIssue('INVALID_DISCOVERY_RESPONSE')] };
  }

  let keyParts: unknown;
  try {
    keyParts = JSON.parse(expectedDiscoveryRequestKey);
  } catch {
    return { response: null, issues: [createIssue('DISCOVERY_KEY_MISMATCH')] };
  }
  if (!Array.isArray(keyParts) || keyParts.length !== 3) {
    return { response: null, issues: [createIssue('DISCOVERY_KEY_MISMATCH')] };
  }
  const keyPrefix: unknown = keyParts[0];
  if (keyPrefix !== routeRequestKey) {
    return { response: null, issues: [createIssue('DISCOVERY_KEY_MISMATCH')] };
  }

  const requestedGeometry: unknown = keyParts[1];
  if (JSON.stringify(requestedGeometry) !== JSON.stringify(route.geometry)) {
    return { response: null, issues: [createIssue('DISCOVERY_KEY_MISMATCH')] };
  }

  const candidates = response.candidates.filter(
    (candidate): candidate is RoutePoiCandidate => isSelectableRoutePoiCandidate(candidate)
  );
  if (candidates.length !== response.candidates.length) {
    return { response: null, issues: [createIssue('INVALID_CANDIDATE')] };
  }
  const candidateIds = createRoutePoiCandidateSelectionIds(candidates);
  if (candidateIds.some((selectionId) => selectionId === null)) {
    return { response: null, issues: [createIssue('INVALID_CANDIDATE')] };
  }
  return {
    response: {
      candidates,
      candidate_count: response.candidate_count,
      corridor_radius_meters: response.corridor_radius_meters
    },
    issues: []
  };
}

function buildCurrentCandidateMap(
  response: RoutePoiDiscoveryResponse
): Map<string, RoutePoiCandidate> {
  const ids = createRoutePoiCandidateSelectionIds(response.candidates);
  const candidates = new Map<string, RoutePoiCandidate>();
  response.candidates.forEach((candidate, index) => {
    const selectionId = ids[index];
    if (selectionId && !candidates.has(selectionId)) {
      candidates.set(selectionId, candidate);
    }
  });
  return candidates;
}

function validateSelection(
  selection: RoutePoiSelectionState,
  response: RoutePoiDiscoveryResponse
): {
  selected: Array<{ selectionId: string; candidate: RoutePoiCandidate }>;
  issues: RouteItineraryIssue[];
} {
  const selectionValue: unknown = selection;
  if (
    !isRecord(selectionValue)
    || !Array.isArray(selectionValue.candidates)
    || !Array.isArray(selectionValue.selectedIds)
  ) {
    return { selected: [], issues: [createIssue('INVALID_SELECTION_STATE')] };
  }

  const currentCandidates = buildCurrentCandidateMap(response);
  const stateCandidates = new Map<string, RoutePoiCandidate>();
  for (const entry of selectionValue.candidates) {
    if (!isRecord(entry) || typeof entry.selectionId !== 'string' || !entry.selectionId) {
      return { selected: [], issues: [createIssue('INVALID_SELECTION_STATE')] };
    }
    if (!isSelectableRoutePoiCandidate(entry.candidate)) {
      return { selected: [], issues: [createIssue('INVALID_SELECTION_STATE')] };
    }
    const candidateId = createRoutePoiCandidateSelectionIds([entry.candidate])[0];
    if (candidateId !== entry.selectionId) {
      return { selected: [], issues: [createIssue('INVALID_SELECTION_STATE')] };
    }
    stateCandidates.set(entry.selectionId, entry.candidate);
  }

  const selectedIds: unknown[] = selectionValue.selectedIds;
  const seen = new Set<string>();
  const selected: Array<{ selectionId: string; candidate: RoutePoiCandidate }> = [];
  for (const selectionId of selectedIds) {
    if (typeof selectionId !== 'string' || selectionId.trim().length === 0) {
      return { selected: [], issues: [createIssue('INVALID_SELECTION_ID')] };
    }
    if (seen.has(selectionId)) {
      return { selected: [], issues: [createIssue('DUPLICATE_STOP_ID')] };
    }
    seen.add(selectionId);

    const candidate = currentCandidates.get(selectionId);
    if (!candidate || !stateCandidates.has(selectionId)) {
      return { selected: [], issues: [createIssue('SELECTION_NOT_CURRENT')] };
    }
    selected.push({ selectionId, candidate });
  }
  return { selected, issues: [] };
}

function getCandidateName(candidate: RoutePoiCandidate): string | null {
  return candidate.name?.trim() || null;
}

function getCandidateAddress(candidate: RoutePoiCandidate): string | null {
  return candidate.address?.trim() || candidate.district?.trim() || null;
}

export function validateRouteItinerarySequence(value: unknown): RouteItineraryIssue[] {
  if (!Array.isArray(value) || value.length < 2) {
    return [createIssue('INVALID_STOP_SEQUENCE')];
  }

  const issues: RouteItineraryIssue[] = [];
  const seenIds = new Set<string>();
  let expectedSelectionOrder = 1;
  value.forEach((valueStop, index) => {
    if (!isRecord(valueStop)) {
      issues.push(createIssue('INVALID_STOP'));
      return;
    }

    const stop = valueStop;
    if (
      typeof stop.id !== 'string'
      || stop.id.length === 0
      || typeof stop.name !== 'string'
      || stop.name.trim().length === 0
      || !isValidRouteCoordinate(stop.coordinate)
    ) {
      issues.push(createIssue('INVALID_STOP'));
    }
    if (typeof stop.id === 'string') {
      if (seenIds.has(stop.id)) issues.push(createIssue('DUPLICATE_STOP_ID'));
      seenIds.add(stop.id);
    }
    if (stop.itineraryOrder !== index + 1) {
      issues.push(createIssue('INVALID_STOP_ORDER'));
    }

    const expectedType = index === 0
      ? 'origin'
      : index === value.length - 1
        ? 'destination'
        : 'poi';
    if (stop.stopType !== expectedType) {
      issues.push(createIssue('INVALID_STOP_SEQUENCE'));
    }

    if (expectedType === 'origin' && stop.id !== 'origin') {
      issues.push(createIssue('INVALID_STOP_SEQUENCE'));
    } else if (expectedType === 'destination' && stop.id !== 'destination') {
      issues.push(createIssue('INVALID_STOP_SEQUENCE'));
    } else if (expectedType === 'poi') {
      if (
        typeof stop.selectionId !== 'string'
        || stop.selectionId.length === 0
        || stop.id !== `poi:${stop.selectionId}`
        || stop.selectionOrder !== expectedSelectionOrder
      ) {
        issues.push(createIssue('INVALID_STOP_SEQUENCE'));
      }
      expectedSelectionOrder += 1;
    }
  });
  return issues;
}

export function createRouteItineraryDraft(
  input: RouteItineraryDraftInput
): RouteItineraryDraft {
  const id = createDraftId(input.origin, input.destination, input.selection);
  const issues: RouteItineraryIssue[] = [];

  if (!isRecord(input.origin)) {
    issues.push(createIssue('ORIGIN_INVALID'));
  } else if (input.origin.status !== 'selected') {
    issues.push(createIssue('ORIGIN_UNRESOLVED'));
  } else if (!isValidLocationItem(input.origin.selectedLocation)) {
    issues.push(createIssue('ORIGIN_INVALID'));
  }
  if (!isRecord(input.destination)) {
    issues.push(createIssue('DESTINATION_INVALID'));
  } else if (input.destination.status !== 'selected') {
    issues.push(createIssue('DESTINATION_UNRESOLVED'));
  } else if (!isValidLocationItem(input.destination.selectedLocation)) {
    issues.push(createIssue('DESTINATION_INVALID'));
  }

  const resolvedOrigin = getSelectedLocation(input.origin);
  const resolvedDestination = getSelectedLocation(input.destination);
  if (!resolvedOrigin || !resolvedDestination) return invalidDraft(id, issues);

  if (!input.route) {
    issues.push(createIssue('ROUTE_UNAVAILABLE'));
  } else {
    const originCoordinate = {
      latitude: resolvedOrigin.latitude,
      longitude: resolvedOrigin.longitude
    };
    const destinationCoordinate = {
      latitude: resolvedDestination.latitude,
      longitude: resolvedDestination.longitude
    };
    if (
      !isValidRouteCoordinate(input.route.origin)
      || !isValidRouteCoordinate(input.route.destination)
      || !sameCoordinate(input.route.origin, originCoordinate)
      || !sameCoordinate(input.route.destination, destinationCoordinate)
    ) {
      issues.push(createIssue('ROUTE_ENDPOINT_MISMATCH'));
    }
    if (
      !input.routeRequestKey
      || input.routeRequestKey !== getRouteRequestKey(originCoordinate, destinationCoordinate)
    ) {
      issues.push(createIssue('ROUTE_IDENTITY_MISMATCH'));
    }
    if (!isValidRouteGeometry(input.route)) {
      issues.push(createIssue('INVALID_ROUTE_GEOMETRY'));
    }
  }
  if (issues.length > 0) return invalidDraft(id, issues);

  const routeRequestKey = input.routeRequestKey!;
  const discovery = validateDiscovery(
    input.discovery,
    input.expectedDiscoveryRequestKey,
    routeRequestKey,
    input.route!
  );
  if (discovery.issues.length > 0 || !discovery.response) {
    return invalidDraft(id, discovery.issues);
  }

  const selection = validateSelection(input.selection, discovery.response);
  if (selection.issues.length > 0) return invalidDraft(id, selection.issues);

  const stops: RouteItineraryStop[] = [
    {
      id: 'origin',
      stopType: 'origin',
      coordinate: {
        latitude: resolvedOrigin.latitude,
        longitude: resolvedOrigin.longitude
      },
      name: resolvedOrigin.display_name,
      itineraryOrder: 1
    },
    ...selection.selected.map(({ selectionId, candidate }, index): RouteItineraryPoiStop => ({
      id: `poi:${selectionId}`,
      stopType: 'poi',
      coordinate: {
        latitude: candidate.latitude,
        longitude: candidate.longitude
      },
      name: getCandidateName(candidate) ?? 'Place name unavailable',
      category: candidate.category?.trim() || null,
      address: getCandidateAddress(candidate),
      sourcePoiId: candidate.poi_id?.trim() || null,
      selectionId,
      selectionOrder: index + 1,
      itineraryOrder: index + 2
    })),
    {
      id: 'destination',
      stopType: 'destination',
      coordinate: {
        latitude: resolvedDestination.latitude,
        longitude: resolvedDestination.longitude
      },
      name: resolvedDestination.display_name,
      itineraryOrder: selection.selected.length + 2
    }
  ];

  const sequenceIssues = validateRouteItinerarySequence(stops);
  if (sequenceIssues.length > 0) return invalidDraft(id, sequenceIssues);

  return {
    kind: 'route-itinerary-draft',
    id,
    stops,
    selectedPoiCount: selection.selected.length,
    validation: { status: 'valid', issues: [] }
  };
}
