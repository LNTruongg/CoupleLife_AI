import assert from 'node:assert/strict';
import { setImmediate } from 'node:timers/promises';
import { test } from 'node:test';
import { HCM_LOCATIONS } from '../src/data/hcmLocations.ts';
import {
  createSelectedTripLocation,
  createTripLocationFromInput
} from '../src/components/itinerary/locationResolution.ts';
import {
  createRoutePoiDiscoveryRequest,
  RoutePoiDiscoveryController,
  type RoutePoiDiscoveryState
} from '../src/services/routePoiLifecycle.ts';
import type {
  RoutePoiDiscoveryRequest,
  RoutePoiDiscoveryResponse
} from '../src/services/routePoiTypes.ts';
import type { RoutingResult } from '../src/services/routingTypes.ts';

function findLocation(id: string) {
  const location = HCM_LOCATIONS.find((item) => item.id === id);
  assert.ok(location, `Expected location ${id} in the local dataset`);
  return location;
}

function routeFor(
  origin: ReturnType<typeof findLocation>,
  destination: ReturnType<typeof findLocation>,
  coordinates: [number, number][]
): RoutingResult {
  return {
    origin: { latitude: origin.latitude, longitude: origin.longitude },
    destination: { latitude: destination.latitude, longitude: destination.longitude },
    geometry: { type: 'LineString', coordinates },
    distance_meters: 1200,
    duration_seconds: 600,
    provider: { name: 'OSRM', profile: 'driving' }
  };
}

const emptyResponse = (): RoutePoiDiscoveryResponse => ({
  candidates: [],
  candidate_count: 0,
  corridor_radius_meters: 500
});

const candidateResponse = (): RoutePoiDiscoveryResponse => ({
  candidates: [{
    latitude: 10.71,
    longitude: 106.71,
    distance_to_route_meters: 100,
    nearest_route_coordinate: [106.7, 10.7],
    nearest_segment_index: 0
  }],
  candidate_count: 1,
  corridor_radius_meters: 500
});

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((resolvePromise, rejectPromise) => {
    resolve = resolvePromise;
    reject = rejectPromise;
  });
  return { promise, resolve, reject };
}

test('requires two resolved endpoints and builds the request from actual route geometry', () => {
  const origin = findLocation('landmark-diamond-plaza');
  const destination = findLocation('landmark-dinh-doc-lap');
  const originSelection = createSelectedTripLocation(origin);
  const destinationSelection = createSelectedTripLocation(destination);
  const route = routeFor(origin, destination, [
    [origin.longitude, origin.latitude],
    [106.701, 10.775],
    [destination.longitude, destination.latitude]
  ]);

  assert.equal(createRoutePoiDiscoveryRequest(
    route,
    originSelection,
    createTripLocationFromInput(''),
    ['Romantic'],
    'quiet cafe'
  ), null);
  assert.equal(createRoutePoiDiscoveryRequest(
    route,
    createTripLocationFromInput(''),
    destinationSelection,
    ['Romantic'],
    'quiet cafe'
  ), null);

  const request = createRoutePoiDiscoveryRequest(
    route,
    originSelection,
    destinationSelection,
    ['Romantic', 'Photography'],
    'quiet cafe'
  );
  assert.ok(request);
  assert.equal(request.geometry, route.geometry);
  assert.deepEqual(request.geometry.coordinates, route.geometry.coordinates);
  assert.equal(request.preference_query, 'Romantic. Photography. quiet cafe');
});

test('does not use a route whose resolved endpoints do not match the selected A and B', () => {
  const origin = findLocation('landmark-diamond-plaza');
  const destination = findLocation('landmark-dinh-doc-lap');
  const otherDestination = findLocation('district-q1');
  const route = routeFor(origin, otherDestination, [
    [origin.longitude, origin.latitude],
    [otherDestination.longitude, otherDestination.latitude]
  ]);

  assert.equal(createRoutePoiDiscoveryRequest(
    route,
    createSelectedTripLocation(origin),
    createSelectedTripLocation(destination),
    [],
    ''
  ), null);
});

test('cancels older route requests and ignores stale responses after a route change', async () => {
  const origin = findLocation('landmark-diamond-plaza');
  const destination = findLocation('landmark-dinh-doc-lap');
  const request = createRoutePoiDiscoveryRequest(
    routeFor(origin, destination, [
      [origin.longitude, origin.latitude],
      [destination.longitude, destination.latitude]
    ]),
    createSelectedTripLocation(origin),
    createSelectedTripLocation(destination),
    [],
    ''
  );
  assert.ok(request);

  const first = deferred<RoutePoiDiscoveryResponse>();
  const second = deferred<RoutePoiDiscoveryResponse>();
  const pending = [first, second];
  const signals: AbortSignal[] = [];
  let callCount = 0;
  const states: RoutePoiDiscoveryState[] = [];
  const controller = new RoutePoiDiscoveryController(
    (state) => states.push(state),
    (_request, signal) => {
      callCount += 1;
      if (signal) signals.push(signal);
      return pending[callCount - 1].promise;
    }
  );

  controller.start('route-one', request);
  controller.start('route-two', {
    ...request,
    geometry: {
      type: 'LineString',
      coordinates: [
        [origin.longitude, origin.latitude],
        [106.702, 10.776],
        [destination.longitude, destination.latitude]
      ]
    }
  });
  assert.equal(callCount, 2);
  assert.equal(signals[0].aborted, true);

  second.resolve(candidateResponse());
  await setImmediate();
  assert.equal(states.at(-1)?.status, 'success');
  assert.equal(
    states.at(-1)?.status === 'success' ? states.at(-1)?.response.candidate_count : 0,
    1
  );

  first.resolve(emptyResponse());
  await setImmediate();
  assert.equal(states.at(-1)?.status, 'success');
  assert.equal(
    states.at(-1)?.status === 'success' ? states.at(-1)?.response.candidate_count : 0,
    1
  );
});

test('deduplicates an active request and represents empty results distinctly', async () => {
  const origin = findLocation('landmark-diamond-plaza');
  const destination = findLocation('landmark-dinh-doc-lap');
  const request = createRoutePoiDiscoveryRequest(
    routeFor(origin, destination, [
      [origin.longitude, origin.latitude],
      [destination.longitude, destination.latitude]
    ]),
    createSelectedTripLocation(origin),
    createSelectedTripLocation(destination),
    [],
    ''
  );
  assert.ok(request);

  let callCount = 0;
  const states: RoutePoiDiscoveryState[] = [];
  const controller = new RoutePoiDiscoveryController(
    (state) => states.push(state),
    async () => {
      callCount += 1;
      return emptyResponse();
    }
  );

  controller.start('same-route', request);
  controller.start('same-route', request);
  await setImmediate();
  assert.equal(callCount, 1);
  assert.equal(states.at(-1)?.status, 'empty');
});

test('disposing the planner lifecycle cancels its pending request', () => {
  const request: RoutePoiDiscoveryRequest = {
    geometry: {
      type: 'LineString',
      coordinates: [[106.7, 10.7], [106.8, 10.8]]
    }
  };
  let capturedSignal: AbortSignal | undefined;
  const controller = new RoutePoiDiscoveryController(
    () => {},
    (_request, signal) => {
      capturedSignal = signal;
      return new Promise<RoutePoiDiscoveryResponse>(() => {});
    }
  );

  controller.start('pending', request);
  controller.dispose();
  assert.equal(capturedSignal?.aborted, true);
});
