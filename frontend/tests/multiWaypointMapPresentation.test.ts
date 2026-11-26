import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createMapRoutePresentation } from '../src/components/itinerary/multiWaypointMapPresentation.ts';
import { getRoutePoiMarkerLatLng } from '../src/components/itinerary/routePoiPresentation.ts';
import type { MultiWaypointRoutingState } from '../src/services/multiWaypointRoutingLifecycle.ts';
import type { RouteItineraryDraft } from '../src/services/routeItinerary.ts';
import type { RoutingResult } from '../src/services/routingTypes.ts';

const contextKey = 'current-discovery-context';

const fallbackRoute: RoutingResult = {
  origin: { latitude: 10.77, longitude: 106.7 },
  destination: { latitude: 10.8, longitude: 106.73 },
  geometry: { type: 'LineString', coordinates: [[106.7, 10.77], [106.73, 10.8]] },
  distance_meters: 4000,
  duration_seconds: 800,
  provider: { name: 'OSRM', profile: 'driving' }
};

function draft(selectionId = 'selected-1'): RouteItineraryDraft {
  return {
    kind: 'route-itinerary-draft',
    id: `draft:${selectionId}`,
    stops: [
      { id: 'origin', stopType: 'origin', coordinate: fallbackRoute.origin, name: 'Origin', itineraryOrder: 1 },
      {
        id: `poi:${selectionId}`,
        stopType: 'poi',
        coordinate: { latitude: 10.785, longitude: 106.715 },
        name: 'Venue',
        category: 'Cafe',
        address: 'Address',
        sourcePoiId: 'poi-source',
        selectionId,
        selectionOrder: 1,
        itineraryOrder: 2
      },
      { id: 'destination', stopType: 'destination', coordinate: fallbackRoute.destination, name: 'Destination', itineraryOrder: 3 }
    ],
    selectedPoiCount: 1,
    validation: { status: 'valid', issues: [] }
  };
}

function successfulState(currentDraft = draft()): MultiWaypointRoutingState {
  const stops = currentDraft.stops;
  const coordinates: [number, number][] = [
    [106.7, 10.77],
    [106.708, 10.779],
    [106.715, 10.785],
    [106.722, 10.791],
    [106.73, 10.8]
  ];
  return {
    status: 'success',
    requestId: 'multi-route-1',
    draftId: currentDraft.id,
    contextKey,
    result: {
      request_id: 'multi-route-1',
      status: 'success',
      provider: { name: 'OSRM', profile: 'driving' },
      geometry: { type: 'LineString', coordinates },
      distance_meters: 5100,
      duration_seconds: 1100,
      waypoints: stops.map((stop, order) => ({
        waypoint_id: stop.id,
        role: stop.stopType === 'poi' ? 'intermediate' : stop.stopType,
        order,
        original_coordinate: stop.coordinate,
        snapped_coordinate: order === 1 ? { latitude: 10.784, longitude: 106.714 } : null,
        snap_distance_meters: order === 1 ? 20 : null
      })),
      legs: stops.slice(0, -1).map((stop, leg_index) => ({
        leg_index,
        origin_waypoint_id: stop.id,
        destination_waypoint_id: stops[leg_index + 1]!.id,
        geometry: { type: 'LineString', coordinates: coordinates.slice(leg_index * 2, leg_index * 2 + 3) },
        distance_meters: 2550,
        duration_seconds: 550
      }))
    }
  };
}

test('selects only the current successful multi-waypoint geometry without merging the A-to-B fallback', () => {
  const currentDraft = draft();
  const presentation = createMapRoutePresentation(
    fallbackRoute,
    currentDraft,
    successfulState(currentDraft),
    contextKey
  );

  assert.equal(presentation.source, 'multi-waypoint');
  assert.deepEqual(presentation.route.geometry.coordinates, [
    [106.7, 10.77],
    [106.708, 10.779],
    [106.715, 10.785],
    [106.722, 10.791],
    [106.73, 10.8]
  ]);
  assert.notDeepEqual(presentation.route.geometry.coordinates, fallbackRoute.geometry.coordinates);
  assert.deepEqual(presentation.route.origin, fallbackRoute.origin);
  assert.deepEqual(presentation.route.destination, fallbackRoute.destination);
});

test('uses the A-to-B fallback while multi-waypoint calculation is absent, loading, failed, or cancelled', () => {
  const currentDraft = draft();
  const states: MultiWaypointRoutingState[] = [
    { status: 'idle' },
    { status: 'loading', requestId: 'multi-route-2', draftId: currentDraft.id, contextKey },
    { status: 'error', requestId: 'multi-route-2', draftId: currentDraft.id, contextKey, message: 'failed' }
  ];

  for (const state of states) {
    const presentation = createMapRoutePresentation(fallbackRoute, currentDraft, state, contextKey);
    assert.equal(presentation.source, 'fallback');
    assert.equal(presentation.route, fallbackRoute);
  }
});

test('rejects stale route state after a selection, order, context, or request identity change', () => {
  const currentDraft = draft();
  const state = successfulState(currentDraft);
  const staleStates: MultiWaypointRoutingState[] = [
    { ...state, draftId: draft('selected-2').id },
    { ...state, contextKey: 'replaced-discovery-context' },
    { ...state, result: { ...state.result, request_id: 'late-request' } },
    {
      ...state,
      result: {
        ...state.result,
        waypoints: [state.result.waypoints[0]!, state.result.waypoints[2]!, state.result.waypoints[1]!]
      }
    }
  ];

  for (const staleState of staleStates) {
    const presentation = createMapRoutePresentation(fallbackRoute, currentDraft, staleState, contextKey);
    assert.equal(presentation.source, 'fallback');
    assert.equal(presentation.route, fallbackRoute);
  }
});

test('venue marker coordinates remain venue coordinates when routing supplies a snapped waypoint', () => {
  const venue = { latitude: 10.785, longitude: 106.715 };
  const snappedWaypoint = { latitude: 10.784, longitude: 106.714 };
  assert.deepEqual(getRoutePoiMarkerLatLng(venue), [10.785, 106.715]);
  assert.notDeepEqual(getRoutePoiMarkerLatLng(venue), [snappedWaypoint.latitude, snappedWaypoint.longitude]);
});
