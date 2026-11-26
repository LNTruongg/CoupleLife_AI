import assert from 'node:assert/strict';
import { test } from 'node:test';
import { HCM_LOCATIONS } from '../src/data/hcmLocations.ts';
import { createSelectedTripLocation } from '../src/components/itinerary/locationResolution.ts';
import type { RoutePoiCandidate } from '../src/services/routePoiTypes.ts';
import {
  createRoutePoiSelectionCandidates,
  createRoutePoiSelectionState,
  deselectRoutePoi,
  selectRoutePoi
} from '../src/services/routePoiSelection.ts';
import {
  createRouteItineraryDraft,
  type RouteItineraryDraft
} from '../src/services/routeItinerary.ts';
import {
  createMapRoutePresentation
} from '../src/components/itinerary/multiWaypointMapPresentation.ts';
import { optimizeIntermediateStops } from '../src/services/routeItineraryOptimizer.ts';
import type { MultiWaypointRoutingState } from '../src/services/multiWaypointRoutingLifecycle.ts';
import type { RoutingResult } from '../src/services/routingTypes.ts';

const originItem = HCM_LOCATIONS[0]!;
const destinationItem = HCM_LOCATIONS[1]!;

const originSelection = createSelectedTripLocation(originItem);
const destinationSelection = createSelectedTripLocation(destinationItem);

const baseRoute: RoutingResult = {
  origin: { latitude: originItem.latitude, longitude: originItem.longitude },
  destination: { latitude: destinationItem.latitude, longitude: destinationItem.longitude },
  geometry: {
    type: 'LineString',
    coordinates: [
      [originItem.longitude, originItem.latitude],
      [destinationItem.longitude, destinationItem.latitude]
    ]
  },
  distance_meters: 1500,
  duration_seconds: 400,
  provider: { name: 'OSRM', profile: 'driving' }
};

const routeRequestKey = JSON.stringify([
  baseRoute.origin.latitude,
  baseRoute.origin.longitude,
  baseRoute.destination.latitude,
  baseRoute.destination.longitude
]);

const discoveryKey = JSON.stringify([
  routeRequestKey,
  baseRoute.geometry,
  null
]);

const candidate1: RoutePoiCandidate = {
  poi_id: 'poi-1',
  name: 'Stop 1 Cafe',
  latitude: 10.778,
  longitude: 106.699,
  category: 'Cafe',
  address: '123 Le Loi',
  distance_to_route_meters: 50,
  nearest_route_coordinate: [106.699, 10.778],
  nearest_segment_index: 0,
  route_progress: 0.3
};

const candidate2: RoutePoiCandidate = {
  poi_id: 'poi-2',
  name: 'Stop 2 Museum',
  latitude: 10.78,
  longitude: 106.701,
  category: 'Museum',
  address: '456 Nguyen Hue',
  distance_to_route_meters: 80,
  nearest_route_coordinate: [106.701, 10.78],
  nearest_segment_index: 0,
  route_progress: 0.7
};

function buildDraft(selection: ReturnType<typeof createRoutePoiSelectionState>): RouteItineraryDraft {
  return createRouteItineraryDraft({
    origin: originSelection,
    destination: destinationSelection,
    route: baseRoute,
    routeRequestKey,
    expectedDiscoveryRequestKey: discoveryKey,
    discovery: {
      status: 'success',
      requestKey: discoveryKey,
      response: {
        candidate_count: 2,
        corridor_radius_meters: 1500,
        candidates: [candidate1, candidate2]
      }
    },
    selection
  });
}

test('adding POIs to itinerary creates ordered multi-stop sequence with A, stops, B', () => {
  const selectionCandidates = createRoutePoiSelectionCandidates([candidate1, candidate2]);
  let selectionState = createRoutePoiSelectionState(selectionCandidates);

  // Initial draft has 0 intermediate stops
  let draft = buildDraft(selectionState);
  assert.equal(draft.validation.status, 'valid');
  assert.equal(draft.selectedPoiCount, 0);
  assert.equal(draft.stops.length, 2);
  assert.equal(draft.stops[0]?.stopType, 'origin');
  assert.equal(draft.stops[1]?.stopType, 'destination');

  // Select Stop 1
  selectionState = selectRoutePoi(selectionState, selectionCandidates[0]!.selectionId);
  draft = buildDraft(selectionState);
  assert.equal(draft.validation.status, 'valid');
  assert.equal(draft.selectedPoiCount, 1);
  assert.equal(draft.stops.length, 3);
  assert.equal(draft.stops[0]?.stopType, 'origin');
  assert.equal(draft.stops[1]?.stopType, 'poi');
  assert.equal(draft.stops[1]?.name, 'Stop 1 Cafe');
  assert.equal(draft.stops[2]?.stopType, 'destination');

  // Select Stop 2
  selectionState = selectRoutePoi(selectionState, selectionCandidates[1]!.selectionId);
  draft = buildDraft(selectionState);
  assert.equal(draft.validation.status, 'valid');
  assert.equal(draft.selectedPoiCount, 2);
  assert.equal(draft.stops.length, 4);
  assert.equal(draft.stops[0]?.stopType, 'origin');
  assert.equal(draft.stops[1]?.name, 'Stop 1 Cafe');
  assert.equal(draft.stops[2]?.name, 'Stop 2 Museum');
  assert.equal(draft.stops[3]?.stopType, 'destination');
});

test('deduplicates selection so selecting same POI twice does not add duplicate stops', () => {
  const selectionCandidates = createRoutePoiSelectionCandidates([candidate1]);
  let selectionState = createRoutePoiSelectionState(selectionCandidates);

  selectionState = selectRoutePoi(selectionState, selectionCandidates[0]!.selectionId);
  selectionState = selectRoutePoi(selectionState, selectionCandidates[0]!.selectionId);
  const draft = buildDraft(selectionState);

  assert.equal(draft.validation.status, 'valid');
  assert.equal(draft.selectedPoiCount, 1);
  assert.equal(draft.stops.length, 3);
});

test('removing an intermediate stop updates sequence and re-indexes remaining stops', () => {
  const selectionCandidates = createRoutePoiSelectionCandidates([candidate1, candidate2]);
  let selectionState = createRoutePoiSelectionState(selectionCandidates);

  // Add both
  selectionState = selectRoutePoi(selectionState, selectionCandidates[0]!.selectionId);
  selectionState = selectRoutePoi(selectionState, selectionCandidates[1]!.selectionId);

  // Remove Stop 1
  selectionState = deselectRoutePoi(selectionState, selectionCandidates[0]!.selectionId);
  const draft = buildDraft(selectionState);

  assert.equal(draft.validation.status, 'valid');
  assert.equal(draft.selectedPoiCount, 1);
  assert.equal(draft.stops.length, 3);
  assert.equal(draft.stops[0]?.stopType, 'origin');
  assert.equal(draft.stops[1]?.name, 'Stop 2 Museum');
  if (draft.stops[1]?.stopType === 'poi') {
    assert.equal(draft.stops[1].selectionOrder, 1);
    assert.equal(draft.stops[1].itineraryOrder, 2);
  }
  assert.equal(draft.stops[2]?.stopType, 'destination');
});

test('removing all intermediate stops restores original A-to-B route fallback presentation', () => {
  const selectionCandidates = createRoutePoiSelectionCandidates([candidate1]);
  let selectionState = createRoutePoiSelectionState(selectionCandidates);

  // Select then deselect
  selectionState = selectRoutePoi(selectionState, selectionCandidates[0]!.selectionId);
  let draft = buildDraft(selectionState);
  assert.equal(draft.selectedPoiCount, 1);

  selectionState = deselectRoutePoi(selectionState, selectionCandidates[0]!.selectionId);
  draft = buildDraft(selectionState);
  assert.equal(draft.selectedPoiCount, 0);

  // When 0 intermediate stops, multi-waypoint state is idle and presentation uses fallback base route
  const idleState: MultiWaypointRoutingState = { status: 'idle' };
  const presentation = createMapRoutePresentation(baseRoute, draft, idleState, discoveryKey);

  assert.equal(presentation.source, 'fallback');
  assert.deepEqual(presentation.route, baseRoute);
});

test('multi-waypoint route presentation uses multi-waypoint geometry when valid and active', () => {
  const selectionCandidates = createRoutePoiSelectionCandidates([candidate1]);
  let selectionState = createRoutePoiSelectionState(selectionCandidates);
  selectionState = selectRoutePoi(selectionState, selectionCandidates[0]!.selectionId);
  const draft = buildDraft(selectionState);

  const coordinates: [number, number][] = [
    [originItem.longitude, originItem.latitude],
    [candidate1.longitude, candidate1.latitude],
    [destinationItem.longitude, destinationItem.latitude]
  ];

  const successState: MultiWaypointRoutingState = {
    status: 'success',
    requestId: 'req-1',
    draftId: draft.id,
    contextKey: discoveryKey,
    result: {
      request_id: 'req-1',
      status: 'success',
      provider: { name: 'OSRM', profile: 'driving' },
      geometry: { type: 'LineString', coordinates },
      distance_meters: 2200,
      duration_seconds: 550,
      waypoints: draft.stops.map((stop, order) => ({
        waypoint_id: stop.id,
        role: stop.stopType === 'poi' ? 'intermediate' : stop.stopType,
        order,
        original_coordinate: stop.coordinate,
        snapped_coordinate: null,
        snap_distance_meters: null
      })),
      legs: draft.stops.slice(0, -1).map((stop, leg_index) => ({
        leg_index,
        origin_waypoint_id: stop.id,
        destination_waypoint_id: draft.stops[leg_index + 1]!.id,
        geometry: { type: 'LineString', coordinates: coordinates.slice(leg_index, leg_index + 2) },
        distance_meters: 1100,
        duration_seconds: 275
      }))
    }
  };

  const presentation = createMapRoutePresentation(baseRoute, draft, successState, discoveryKey);
  assert.equal(presentation.source, 'multi-waypoint');
  assert.equal(presentation.route.distance_meters, 2200);
  assert.equal(presentation.route.duration_seconds, 550);
  assert.equal(presentation.route.geometry.coordinates.length, 3);
});

test('optimizing itinerary reorders selected stops to match forward route progression and updates draft stops', () => {
  // candidate1 has route_progress: 0.3, candidate2 has route_progress: 0.7
  const selectionCandidates = createRoutePoiSelectionCandidates([candidate1, candidate2]);
  let selectionState = createRoutePoiSelectionState(selectionCandidates);

  // User selects candidate 2 first (progress 0.7), then candidate 1 (progress 0.3)
  selectionState = selectRoutePoi(selectionState, selectionCandidates[1]!.selectionId);
  selectionState = selectRoutePoi(selectionState, selectionCandidates[0]!.selectionId);

  let draft = buildDraft(selectionState);
  assert.equal(draft.stops[1]?.name, 'Stop 2 Museum');
  assert.equal(draft.stops[2]?.name, 'Stop 1 Cafe');

  // Trigger optimization
  const optimization = optimizeIntermediateStops(
    selectionState.selectedIds,
    selectionCandidates,
    baseRoute.origin,
    baseRoute.destination
  );

  assert.equal(optimization.changed, true);
  assert.deepEqual(optimization.optimizedIds, [
    selectionCandidates[0]!.selectionId,
    selectionCandidates[1]!.selectionId
  ]);

  // Update selectionState with optimized ids
  selectionState = {
    ...selectionState,
    selectedIds: optimization.optimizedIds
  };

  draft = buildDraft(selectionState);
  assert.equal(draft.stops.length, 4);
  assert.equal(draft.stops[0]?.stopType, 'origin');
  assert.equal(draft.stops[1]?.name, 'Stop 1 Cafe'); // now Stop 1 is first!
  assert.equal(draft.stops[2]?.name, 'Stop 2 Museum'); // Stop 2 is second!
  assert.equal(draft.stops[3]?.stopType, 'destination');
});

test('removing a stop after optimization preserves the remaining optimized sequence', () => {
  const selectionCandidates = createRoutePoiSelectionCandidates([candidate1, candidate2]);
  let selectionState = {
    ...createRoutePoiSelectionState(selectionCandidates),
    selectedIds: [selectionCandidates[0]!.selectionId, selectionCandidates[1]!.selectionId]
  };

  // Remove first stop
  selectionState = deselectRoutePoi(selectionState, selectionCandidates[0]!.selectionId);
  const draft = buildDraft(selectionState);

  assert.equal(draft.selectedPoiCount, 1);
  assert.equal(draft.stops.length, 3);
  assert.equal(draft.stops[1]?.name, 'Stop 2 Museum');
});

test('adding a new stop after optimization appends cleanly to the sequence', () => {
  const selectionCandidates = createRoutePoiSelectionCandidates([candidate1, candidate2]);
  let selectionState = {
    ...createRoutePoiSelectionState(selectionCandidates),
    selectedIds: [selectionCandidates[0]!.selectionId]
  };

  // Add candidate 2
  selectionState = selectRoutePoi(selectionState, selectionCandidates[1]!.selectionId);
  const draft = buildDraft(selectionState);

  assert.equal(draft.selectedPoiCount, 2);
  assert.equal(draft.stops.length, 4);
  assert.equal(draft.stops[1]?.name, 'Stop 1 Cafe');
  assert.equal(draft.stops[2]?.name, 'Stop 2 Museum');
});
