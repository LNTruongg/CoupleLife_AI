import assert from 'node:assert/strict';
import { test } from 'node:test';
import { clearAccessToken, setAccessToken } from '../src/services/apiClient.ts';
import {
  calculateMultiWaypointRoute,
  createMultiWaypointRoutingRequest,
  MultiWaypointRoutingApiError
} from '../src/services/multiWaypointRoutingApi.ts';
import type { RouteItineraryDraft, RouteItineraryStop } from '../src/services/routeItinerary.ts';
import type {
  MultiWaypointRoutingRequest,
  MultiWaypointRoutingResult
} from '../src/services/multiWaypointRoutingTypes.ts';

function stop(
  id: 'origin' | 'destination' | string,
  stopType: 'origin' | 'poi' | 'destination',
  latitude: number,
  longitude: number,
  itineraryOrder: number,
  selectionId?: string
): RouteItineraryStop {
  if (stopType === 'poi') {
    return {
      id,
      stopType,
      coordinate: { latitude, longitude },
      name: `Stop ${itineraryOrder}`,
      category: 'Cafe',
      address: 'Example address',
      sourcePoiId: 'candidate-1',
      selectionId: selectionId ?? id.replace(/^poi:/, ''),
      selectionOrder: itineraryOrder - 1,
      itineraryOrder
    };
  }
  return {
    id: stopType,
    stopType,
    coordinate: { latitude, longitude },
    name: stopType === 'origin' ? 'Origin A' : 'Destination B',
    itineraryOrder
  };
}

function draftWithPois(count = 1): RouteItineraryDraft {
  const stops: RouteItineraryStop[] = [
    stop('origin', 'origin', 10.77, 106.7, 1),
    ...Array.from({ length: count }, (_, index) => {
      const selectionId = `route-poi:selection-${index + 1}`;
      return stop(
        `poi:${selectionId}`,
        'poi',
        10.775 + index * 0.001,
        106.705 + index * 0.001,
        index + 2,
        selectionId
      );
    }),
    stop('destination', 'destination', 10.78, 106.71, count + 2)
  ];
  return {
    kind: 'route-itinerary-draft',
    id: `draft-${count}`,
    stops,
    selectedPoiCount: count,
    validation: { status: 'valid', issues: [] }
  };
}

function responseFor(request: MultiWaypointRoutingRequest): MultiWaypointRoutingResult {
  const legs = request.waypoints.slice(0, -1).map((from, index) => {
    const to = request.waypoints[index + 1]!;
    return {
      leg_index: index,
      origin_waypoint_id: from.waypoint_id,
      destination_waypoint_id: to.waypoint_id,
      geometry: {
        type: 'LineString' as const,
        coordinates: [
          [from.coordinate.longitude, from.coordinate.latitude] as [number, number],
          [to.coordinate.longitude, to.coordinate.latitude] as [number, number]
        ]
      },
      distance_meters: 1000,
      duration_seconds: 200
    };
  });
  return {
    request_id: request.request_id,
    status: 'success',
    provider: { name: 'OSRM', profile: 'driving' },
    geometry: {
      type: 'LineString',
      coordinates: request.waypoints.map((waypoint) => [
        waypoint.coordinate.longitude,
        waypoint.coordinate.latitude
      ])
    },
    distance_meters: legs.reduce((total, leg) => total + leg.distance_meters, 0),
    duration_seconds: legs.reduce((total, leg) => total + leg.duration_seconds, 0),
    waypoints: request.waypoints.map((waypoint, order) => ({
      waypoint_id: waypoint.waypoint_id,
      role: waypoint.role,
      order,
      original_coordinate: waypoint.coordinate,
      snapped_coordinate: waypoint.coordinate,
      snap_distance_meters: 0
    })),
    legs
  };
}

function replaceFetch(implementation: typeof fetch): () => void {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = implementation;
  return () => {
    globalThis.fetch = originalFetch;
  };
}

test('projects only ordered waypoint identities and coordinates from a valid draft', () => {
  const draft = draftWithPois(2);
  const request = createMultiWaypointRoutingRequest(draft, 'request-1');

  assert.deepEqual(request.waypoints.map(({ waypoint_id, role }) => [waypoint_id, role]), [
    ['origin', 'origin'],
    ['poi:route-poi:selection-1', 'intermediate'],
    ['poi:route-poi:selection-2', 'intermediate'],
    ['destination', 'destination']
  ]);
  assert.deepEqual(request.waypoints.map((waypoint) => waypoint.coordinate), [
    { latitude: 10.77, longitude: 106.7 },
    { latitude: 10.775, longitude: 106.705 },
    { latitude: 10.776, longitude: 106.706 },
    { latitude: 10.78, longitude: 106.71 }
  ]);
  assert.equal(JSON.stringify(request).includes('ranking_score'), false);
  assert.equal(JSON.stringify(request).includes('Example address'), false);
});

test('supports the A to B draft and enforces the ten-waypoint limit', () => {
  assert.deepEqual(
    createMultiWaypointRoutingRequest(draftWithPois(0), 'request-ab').waypoints.map((stop) => stop.role),
    ['origin', 'destination']
  );
  assert.equal(createMultiWaypointRoutingRequest(draftWithPois(8), 'request-limit').waypoints.length, 10);
  assert.throws(
    () => createMultiWaypointRoutingRequest(draftWithPois(9), 'request-too-large'),
    (error: unknown) => error instanceof MultiWaypointRoutingApiError && error.code === 'TOO_MANY_WAYPOINTS'
  );
});

test('rejects invalid draft, sequence, identity, and coordinates before making a request', async () => {
  const invalidDraft = draftWithPois();
  invalidDraft.validation = {
    status: 'invalid',
    issues: [{ code: 'INVALID_STOP', message: 'invalid' }]
  };
  assert.throws(
    () => createMultiWaypointRoutingRequest(invalidDraft, 'request-invalid'),
    (error: unknown) => error instanceof MultiWaypointRoutingApiError && error.code === 'INVALID_DRAFT'
  );

  const invalidSequence = draftWithPois();
  invalidSequence.stops = invalidSequence.stops.map((stop, index) =>
    index === 1 ? { ...stop, id: 'poi:wrong-identity' } : stop
  );
  assert.throws(
    () => createMultiWaypointRoutingRequest(invalidSequence, 'request-sequence'),
    MultiWaypointRoutingApiError
  );

  const invalidCoordinates = draftWithPois();
  invalidCoordinates.stops = invalidCoordinates.stops.map((stop, index) =>
    index === 0
      ? { ...stop, coordinate: { latitude: Number.NaN, longitude: 106.7 } }
      : stop
  );
  let fetchCalls = 0;
  const restoreFetch = replaceFetch(async () => {
    fetchCalls += 1;
    return new Response('{}', { status: 200 });
  });
  try {
    await assert.rejects(
      calculateMultiWaypointRoute(invalidCoordinates, 'request-coordinate'),
      MultiWaypointRoutingApiError
    );
    assert.equal(fetchCalls, 0);
  } finally {
    restoreFetch();
  }
});

test('posts the current draft with the request identity and validates the complete response', async () => {
  const draft = draftWithPois(2);
  let endpoint = '';
  let init: RequestInit | undefined;
  const restoreFetch = replaceFetch(async (input, requestInit) => {
    endpoint = input.toString();
    init = requestInit;
    const body = JSON.parse(String(requestInit?.body)) as MultiWaypointRoutingRequest;
    return new Response(JSON.stringify(responseFor(body)), { status: 200 });
  });
  setAccessToken('frontend-user-token');

  try {
    const result = await calculateMultiWaypointRoute(draft, 'request-post');
    assert.equal(endpoint, '/api/v1/routes/multi-waypoint');
    assert.equal(init?.method, 'POST');
    assert.equal(new Headers(init?.headers).get('Authorization'), 'Bearer frontend-user-token');
    assert.deepEqual(result.waypoints.map((waypoint) => waypoint.waypoint_id), [
      'origin',
      'poi:route-poi:selection-1',
      'poi:route-poi:selection-2',
      'destination'
    ]);
    assert.equal(result.legs.length, 3);
    assert.equal(JSON.stringify(result).includes('frontend-user-token'), false);
  } finally {
    restoreFetch();
    clearAccessToken();
  }
});

test('rejects mismatched request identity, waypoint order, leg count, coordinates, and geometry', async (context) => {
  const draft = draftWithPois(1);
  const valid = responseFor(createMultiWaypointRoutingRequest(draft, 'request-check'));
  const malformedResponses: unknown[] = [];

  malformedResponses.push({ ...valid, request_id: 'stale-request' });
  malformedResponses.push({
    ...valid,
    waypoints: [valid.waypoints[1], valid.waypoints[0], valid.waypoints[2]]
  });
  malformedResponses.push({ ...valid, legs: valid.legs.slice(0, 1) });
  malformedResponses.push({
    ...valid,
    waypoints: valid.waypoints.map((waypoint, index) =>
      index === 1
        ? { ...waypoint, original_coordinate: { latitude: 11, longitude: 107 } }
        : waypoint
    )
  });
  malformedResponses.push({
    ...valid,
    legs: valid.legs.map((leg, index) =>
      index === 0
        ? { ...leg, geometry: { type: 'LineString', coordinates: [[999, 0], [1, 1]] } }
        : leg
    )
  });

  for (const [index, malformed] of malformedResponses.entries()) {
    await context.test(`malformed response ${index + 1}`, async () => {
      const restoreFetch = replaceFetch(async () => new Response(JSON.stringify(malformed), { status: 200 }));
      try {
        await assert.rejects(
          calculateMultiWaypointRoute(draft, 'request-check'),
          (error: unknown) => error instanceof MultiWaypointRoutingApiError && error.code === 'INVALID_RESPONSE'
        );
      } finally {
        restoreFetch();
      }
    });
  }
});

test('preserves cancellation signals when a request is aborted', async () => {
  const controller = new AbortController();
  const restoreFetch = replaceFetch((_input, init) => new Promise((_resolve, reject) => {
    init?.signal?.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')), {
      once: true
    });
  }));
  const request = calculateMultiWaypointRoute(draftWithPois(), 'request-abort', controller.signal);
  controller.abort();

  try {
    await assert.rejects(request);
    assert.equal(controller.signal.aborted, true);
  } finally {
    restoreFetch();
  }
});
