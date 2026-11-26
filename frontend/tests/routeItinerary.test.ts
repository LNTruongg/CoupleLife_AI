import assert from 'node:assert/strict';
import { test } from 'node:test';
import { HCM_LOCATIONS } from '../src/data/hcmLocations.ts';
import {
  createSelectedTripLocation,
  createTripLocationFromInput
} from '../src/components/itinerary/locationResolution.ts';
import {
  createRoutePoiSelectionCandidates,
  createRoutePoiSelectionState,
  reconcileRoutePoiSelection,
  selectRoutePoi,
  type RoutePoiSelectionState
} from '../src/services/routePoiSelection.ts';
import type {
  RoutePoiCandidate,
  RoutePoiDiscoveryResponse
} from '../src/services/routePoiTypes.ts';
import type { RoutePoiDiscoveryState } from '../src/services/routePoiLifecycle.ts';
import type { RoutingResult } from '../src/services/routingTypes.ts';
import {
  createRouteItineraryDraft,
  validateRouteItinerarySequence,
  type RouteItineraryDraftInput
} from '../src/services/routeItinerary.ts';

function location(id: string) {
  const found = HCM_LOCATIONS.find((item) => item.id === id);
  assert.ok(found, `Expected location ${id}`);
  return found;
}

function locationAt(coordinate: { latitude: number; longitude: number }) {
  const found = HCM_LOCATIONS.find((item) =>
    item.latitude === coordinate.latitude && item.longitude === coordinate.longitude
  );
  assert.ok(found, `Expected a location at ${coordinate.latitude}, ${coordinate.longitude}`);
  return found;
}

function candidate(overrides: Partial<RoutePoiCandidate> = {}): RoutePoiCandidate {
  return {
    poi_id: 'poi-one',
    name: 'Cafe One',
    category: 'Cafe',
    address: '1 Example Street',
    latitude: 10.77,
    longitude: 106.7,
    distance_to_route_meters: 125,
    nearest_route_coordinate: [106.7, 10.77],
    nearest_segment_index: 0,
    ...overrides
  };
}

function routeFor(originId = 'landmark-diamond-plaza', destinationId = 'landmark-dinh-doc-lap'): RoutingResult {
  const origin = location(originId);
  const destination = location(destinationId);
  return {
    origin: { latitude: origin.latitude, longitude: origin.longitude },
    destination: { latitude: destination.latitude, longitude: destination.longitude },
    geometry: {
      type: 'LineString',
      coordinates: [
        [origin.longitude, origin.latitude],
        [destination.longitude, destination.latitude]
      ]
    },
    distance_meters: 1200,
    duration_seconds: 600,
    provider: { name: 'OSRM', profile: 'driving' }
  };
}

function routeKey(route: RoutingResult): string {
  return JSON.stringify([
    route.origin.latitude,
    route.origin.longitude,
    route.destination.latitude,
    route.destination.longitude
  ]);
}

function response(candidates: RoutePoiCandidate[]): RoutePoiDiscoveryResponse {
  return {
    candidates,
    candidate_count: candidates.length,
    corridor_radius_meters: 500
  };
}

function context(
  candidates: RoutePoiCandidate[] = [candidate()],
  selectedIndices: number[] = [0],
  route = routeFor()
): RouteItineraryDraftInput {
  const origin = locationAt(route.origin);
  const destination = locationAt(route.destination);
  const requestKey = routeKey(route);
  const discoveryResponse = response(candidates);
  const discoveryKey = JSON.stringify([
    requestKey,
    route.geometry,
    null
  ]);
  const discovery: RoutePoiDiscoveryState = {
    status: candidates.length === 0 ? 'empty' : 'success',
    requestKey: discoveryKey,
    response: discoveryResponse
  };
  const state = createRoutePoiSelectionState(createRoutePoiSelectionCandidates(candidates));
  const selection = selectedIndices.reduce((current, index) => {
    const item = current.candidates[index];
    return item ? selectRoutePoi(current, item.selectionId) : current;
  }, state);

  return {
    origin: createSelectedTripLocation(origin),
    destination: createSelectedTripLocation(destination),
    route,
    routeRequestKey: requestKey,
    expectedDiscoveryRequestKey: discoveryKey,
    discovery,
    selection
  };
}

function build(input: RouteItineraryDraftInput = context()) {
  return createRouteItineraryDraft(input);
}

test('constructs A to B with no selected POIs as a valid empty-selection draft', () => {
  const draft = build(context([], []));

  assert.equal(draft.validation.status, 'valid');
  assert.equal(draft.selectedPoiCount, 0);
  assert.deepEqual(draft.stops.map((stop) => stop.stopType), ['origin', 'destination']);
  assert.deepEqual(draft.stops.map((stop) => stop.itineraryOrder), [1, 2]);
});

test('constructs A to one POI to B with source identity and useful display metadata', () => {
  const draft = build();
  const [origin, poi, destination] = draft.stops;

  assert.equal(draft.validation.status, 'valid');
  assert.equal(draft.selectedPoiCount, 1);
  assert.deepEqual(draft.stops.map((stop) => stop.stopType), ['origin', 'poi', 'destination']);
  assert.equal(origin?.name, location('landmark-diamond-plaza').display_name);
  assert.equal(poi?.name, 'Cafe One');
  assert.equal(poi?.stopType, 'poi');
  if (poi?.stopType === 'poi') {
    assert.equal(poi.selectionOrder, 1);
    assert.equal(poi.itineraryOrder, 2);
    assert.ok(poi.selectionId.startsWith('route-poi:'));
    assert.equal(poi.category, 'Cafe');
    assert.equal(poi.address, '1 Example Street');
  }
  assert.equal(destination?.name, location('landmark-dinh-doc-lap').display_name);
});

test('preserves selection order for multiple POIs and assigns consecutive itinerary positions', () => {
  const places = [
    candidate({ poi_id: 'one', name: 'First selected' }),
    candidate({ poi_id: 'two', name: 'Second selected', latitude: 10.78 }),
    candidate({ poi_id: 'three', name: 'Third selected', latitude: 10.79 })
  ];
  const draft = build(context(places, [2, 0, 1]));

  assert.deepEqual(
    draft.stops.map((stop) => stop.name),
    [
      location('landmark-diamond-plaza').display_name,
      'Third selected',
      'First selected',
      'Second selected',
      location('landmark-dinh-doc-lap').display_name
    ]
  );
  assert.deepEqual(draft.stops.map((stop) => stop.itineraryOrder), [1, 2, 3, 4, 5]);
  assert.deepEqual(
    draft.stops.filter((stop) => stop.stopType === 'poi').map((stop) =>
      stop.stopType === 'poi' ? stop.selectionOrder : null
    ),
    [1, 2, 3]
  );
});

test('uses deterministic stop and draft identities based only on itinerary structure', () => {
  const original = build();
  const repeated = build();
  const changedRanking = build(context([
    candidate({ rank: 99, ranking_score: 0.01, community_stars: 1, review_count: 2 })
  ]));

  assert.equal(original.id, repeated.id);
  assert.deepEqual(original.stops.map((stop) => stop.id), repeated.stops.map((stop) => stop.id));
  assert.equal(original.id, changedRanking.id);
  assert.equal(original.stops[0]?.id, 'origin');
  assert.equal(original.stops.at(-1)?.id, 'destination');
  assert.notEqual(original.stops[1]?.id, original.stops[0]?.id);
  assert.notEqual(original.stops[1]?.id, original.stops.at(-1)?.id);
});

test('changes the draft identity when either endpoint, a POI, or POI order changes', () => {
  const original = build();
  const changedOriginRoute = routeFor('landmark-dinh-doc-lap', 'landmark-diamond-plaza');
  const changedOrigin = build(context([candidate()], [0], changedOriginRoute));
  const changedDestinationRoute = routeFor('landmark-diamond-plaza', 'district-q1');
  const changedDestination = build(context([candidate()], [0], changedDestinationRoute));
  const changedPoi = build(context([
    candidate({ poi_id: 'another-poi', name: 'Different Cafe' })
  ]));
  const orderedCandidates = [
    candidate({ poi_id: 'one', name: 'One' }),
    candidate({ poi_id: 'two', name: 'Two', latitude: 10.78 })
  ];
  const forward = build(context(orderedCandidates, [0, 1]));
  const reverse = build(context(orderedCandidates, [1, 0]));

  assert.notEqual(changedOrigin.id, original.id);
  assert.notEqual(changedDestination.id, original.id);
  assert.notEqual(changedPoi.id, original.id);
  assert.notEqual(forward.id, reverse.id);
});

test('collapses exact duplicate candidate identities into one logical selected stop', () => {
  const duplicate = candidate();
  const input = context([duplicate, { ...duplicate }], [0]);
  const draft = build(input);

  assert.equal(draft.validation.status, 'valid');
  assert.equal(draft.selectedPoiCount, 1);
  assert.equal(draft.stops.filter((stop) => stop.stopType === 'poi').length, 1);

  const selectionCandidate = input.selection.candidates[0]!;
  const duplicateSelection = build({
    ...input,
    selection: {
      candidates: [selectionCandidate, selectionCandidate],
      selectedIds: [selectionCandidate.selectionId]
    }
  });
  assert.equal(duplicateSelection.validation.status, 'valid');
  assert.equal(duplicateSelection.stops.filter((stop) => stop.stopType === 'poi').length, 1);
});

test('reconciles disappeared selections against replacement candidates before rebuilding the draft', () => {
  const first = candidate({ poi_id: 'first', name: 'First place' });
  const second = candidate({ poi_id: 'second', name: 'Second place', latitude: 10.78 });
  const original = context([first, second], [0, 1]);
  const replaced = context([second], []);
  const reconciledSelection = reconcileRoutePoiSelection(
    original.selection,
    createRoutePoiSelectionCandidates([second])
  );
  const updated = build({ ...replaced, selection: reconciledSelection });

  assert.equal(updated.validation.status, 'valid');
  assert.equal(updated.selectedPoiCount, 1);
  assert.deepEqual(
    updated.stops.filter((stop) => stop.stopType === 'poi').map((stop) => stop.name),
    ['Second place']
  );

  const unreconciled = build({
    ...replaced,
    selection: original.selection
  });
  assert.equal(unreconciled.validation.status, 'invalid');
  assert.ok(unreconciled.validation.issues.some((issue) => issue.code === 'SELECTION_NOT_CURRENT'));
});

test('rejects unresolved or malformed endpoints and never invents coordinates', () => {
  const base = context();
  const invalidOrigins = [
    createTripLocationFromInput('Typed address only'),
    createSelectedTripLocation((({ latitude: _latitude, ...rest }) => rest)(
      location('landmark-diamond-plaza')
    )),
    createSelectedTripLocation({
      ...location('landmark-diamond-plaza'),
      latitude: Number.POSITIVE_INFINITY
    }),
    createSelectedTripLocation({
      ...location('landmark-diamond-plaza'),
      latitude: Number.NaN
    }),
    createSelectedTripLocation({
      ...location('landmark-diamond-plaza'),
      longitude: 181
    })
  ];

  for (const origin of invalidOrigins) {
    const draft = build({ ...base, origin });
    assert.equal(draft.validation.status, 'invalid');
    assert.deepEqual(draft.stops, []);
    assert.ok(draft.validation.issues.some((issue) => issue.code.startsWith('ORIGIN_')));
  }

  const invalidDestination = build({
    ...base,
    destination: createTripLocationFromInput('')
  });
  assert.equal(invalidDestination.validation.status, 'invalid');
  assert.deepEqual(invalidDestination.stops, []);

  const missingDestinationCoordinates = build({
    ...base,
    destination: createSelectedTripLocation((({ longitude: _longitude, ...rest }) => rest)(
      location('landmark-dinh-doc-lap')
    ))
  });
  assert.equal(missingDestinationCoordinates.validation.status, 'invalid');
});

test('rejects invalid POI coordinates and missing required candidate fields', () => {
  const invalidPlaces = [
    candidate({ latitude: Number.NaN }),
    candidate({ longitude: Number.POSITIVE_INFINITY }),
    candidate({ latitude: 91 }),
    candidate({ longitude: -181 })
  ];

  for (const place of invalidPlaces) {
    const draft = build(context([place]));
    assert.equal(draft.validation.status, 'invalid');
    assert.deepEqual(draft.stops, []);
    assert.ok(draft.validation.issues.some((issue) => issue.code === 'INVALID_CANDIDATE'));
  }

  const { latitude: _latitude, ...missingLatitude } = candidate();
  const malformedResponse = response([
    missingLatitude as unknown as RoutePoiCandidate
  ]);
  const malformedInput = context();
  const draft = build({
    ...malformedInput,
    discovery: {
      status: 'success',
      requestKey: malformedInput.expectedDiscoveryRequestKey!,
      response: malformedResponse
    }
  });
  assert.equal(draft.validation.status, 'invalid');
  assert.ok(draft.validation.issues.some((issue) => issue.code === 'INVALID_CANDIDATE'));
});

test('rejects invalid, duplicated, and non-current selection identities', () => {
  const base = context();
  const currentId = base.selection.candidates[0]?.selectionId;
  assert.ok(currentId);
  const invalidSelections: RoutePoiSelectionState[] = [
    { ...base.selection, selectedIds: [''] },
    { ...base.selection, selectedIds: [currentId, currentId] },
    { ...base.selection, selectedIds: ['not-in-current-results'] },
    {
      candidates: [{
        selectionId: 'stale-candidate',
        candidate: candidate({ poi_id: 'stale' })
      }],
      selectedIds: ['stale-candidate']
    }
  ];

  for (const selection of invalidSelections) {
    const draft = build({ ...base, selection });
    assert.equal(draft.validation.status, 'invalid');
    assert.deepEqual(draft.stops, []);
  }
});

test('rejects invalid discovery states, stale route results, and failed route calculations', () => {
  const base = context();
  const states: RoutePoiDiscoveryState[] = [
    { status: 'idle' },
    { status: 'loading', requestKey: base.expectedDiscoveryRequestKey! },
    {
      status: 'error',
      requestKey: base.expectedDiscoveryRequestKey!,
      message: 'discovery failed'
    },
    {
      status: 'success',
      requestKey: 'stale-discovery-key',
      response: response([candidate()])
    }
  ];

  for (const discovery of states) {
    const draft = build({ ...base, discovery });
    assert.equal(draft.validation.status, 'invalid');
    assert.deepEqual(draft.stops, []);
  }

  const staleRoute = build({ ...base, routeRequestKey: 'stale-route' });
  const failedRoute = build({ ...base, route: null });
  const changedEndpoints = routeFor('landmark-dinh-doc-lap', 'district-q1');
  const staleEndpoints = build({
    ...base,
    origin: createSelectedTripLocation(location('landmark-dinh-doc-lap')),
    destination: createSelectedTripLocation(location('district-q1')),
    routeRequestKey: routeKey(changedEndpoints)
  });
  assert.equal(staleRoute.validation.status, 'invalid');
  assert.equal(failedRoute.validation.status, 'invalid');
  assert.ok(staleEndpoints.validation.issues.some((issue) => issue.code === 'ROUTE_ENDPOINT_MISMATCH'));
});

test('accepts empty discovery as A to B and rejects inconsistent empty/success responses', () => {
  const empty = build(context([], []));
  assert.equal(empty.validation.status, 'valid');
  assert.deepEqual(empty.stops.map((stop) => stop.stopType), ['origin', 'destination']);

  const base = context();
  const inconsistent = build({
    ...base,
    discovery: {
      status: 'empty',
      requestKey: base.expectedDiscoveryRequestKey!,
      response: response([candidate()])
    }
  });
  assert.equal(inconsistent.validation.status, 'invalid');
  assert.ok(inconsistent.validation.issues.some((issue) => issue.code === 'INVALID_DISCOVERY_RESPONSE'));
});

test('validates that an externally supplied stop sequence has one origin, POIs, then destination', () => {
  const stops = build().stops;
  assert.deepEqual(validateRouteItinerarySequence(stops), []);

  const reordered = [stops[2], stops[1], stops[0]];
  const issues = validateRouteItinerarySequence(reordered);
  assert.ok(issues.some((issue) => issue.code === 'INVALID_STOP_SEQUENCE'));
  assert.ok(issues.some((issue) => issue.code === 'INVALID_STOP_ORDER'));
});

test('draft contains no calculated route geometry, distance, or duration', () => {
  const draft = build();
  assert.equal(draft.kind, 'route-itinerary-draft');
  assert.equal('geometry' in draft, false);
  assert.equal('distance_meters' in draft, false);
  assert.equal('duration_seconds' in draft, false);
  assert.equal('provider' in draft, false);
  assert.equal('geometry' in draft.stops[1]!, false);
  assert.equal('distance_meters' in draft.stops[1]!, false);
  assert.equal('duration_seconds' in draft.stops[1]!, false);
});
