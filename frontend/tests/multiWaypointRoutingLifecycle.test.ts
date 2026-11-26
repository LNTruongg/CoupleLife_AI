import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  isMultiWaypointRoutingStateCurrent,
  MultiWaypointRoutingController,
  type MultiWaypointRoutingState
} from '../src/services/multiWaypointRoutingLifecycle.ts';
import type { RouteItineraryDraft } from '../src/services/routeItinerary.ts';
import type { MultiWaypointRoutingResult } from '../src/services/multiWaypointRoutingTypes.ts';

function draft(id: string): RouteItineraryDraft {
  return {
    kind: 'route-itinerary-draft',
    id,
    stops: [
      {
        id: 'origin',
        stopType: 'origin',
        coordinate: { latitude: 10.77, longitude: 106.7 },
        name: 'Origin A',
        itineraryOrder: 1
      },
      {
        id: 'destination',
        stopType: 'destination',
        coordinate: { latitude: 10.78, longitude: 106.71 },
        name: 'Destination B',
        itineraryOrder: 2
      }
    ],
    selectedPoiCount: 0,
    validation: { status: 'valid', issues: [] }
  };
}

function result(requestId: string): MultiWaypointRoutingResult {
  return {
    request_id: requestId,
    status: 'success',
    provider: { name: 'OSRM', profile: 'driving' },
    geometry: {
      type: 'LineString',
      coordinates: [[106.7, 10.77], [106.71, 10.78]]
    },
    distance_meters: 1000,
    duration_seconds: 200,
    waypoints: [
      {
        waypoint_id: 'origin',
        role: 'origin',
        order: 0,
        original_coordinate: { latitude: 10.77, longitude: 106.7 },
        snapped_coordinate: null,
        snap_distance_meters: null
      },
      {
        waypoint_id: 'destination',
        role: 'destination',
        order: 1,
        original_coordinate: { latitude: 10.78, longitude: 106.71 },
        snapped_coordinate: null,
        snap_distance_meters: null
      }
    ],
    legs: [
      {
        leg_index: 0,
        origin_waypoint_id: 'origin',
        destination_waypoint_id: 'destination',
        geometry: {
          type: 'LineString',
          coordinates: [[106.7, 10.77], [106.71, 10.78]]
        },
        distance_meters: 1000,
        duration_seconds: 200
      }
    ]
  };
}

function deferred<T>() {
  let resolve: (value: T) => void = () => {};
  let reject: (error: Error) => void = () => {};
  const promise = new Promise<T>((resolvePromise, rejectPromise) => {
    resolve = resolvePromise;
    reject = rejectPromise;
  });
  return { promise, resolve, reject };
}

function nextTurn(): Promise<void> {
  return new Promise((resolve) => setImmediate(resolve));
}

test('a newer route request cancels the previous request and ignores its stale success', async () => {
  const first = deferred<MultiWaypointRoutingResult>();
  const second = deferred<MultiWaypointRoutingResult>();
  const signals: AbortSignal[] = [];
  const stateChanges: MultiWaypointRoutingState[] = [];
  let callCount = 0;
  const controller = new MultiWaypointRoutingController(
    (state) => stateChanges.push(state),
    (_draft, _requestId, signal) => {
      signals.push(signal!);
      callCount += 1;
      return callCount === 1 ? first.promise : second.promise;
    }
  );

  controller.start(draft('draft-old'), 'context-old');
  controller.start(draft('draft-current'), 'context-current');
  assert.equal(signals[0]?.aborted, true);

  const currentRequest = stateChanges.at(-1);
  assert.ok(currentRequest?.status === 'loading');
  second.resolve(result(currentRequest.requestId));
  await nextTurn();
  first.resolve(result('multi-route-1'));
  await nextTurn();

  const state = stateChanges.at(-1);
  assert.equal(state?.status, 'success');
  if (state?.status === 'success') {
    assert.equal(state.draftId, 'draft-current');
    assert.equal(state.contextKey, 'context-current');
    assert.equal(state.result.request_id, state.requestId);
  }
});

test('draft and discovery identity changes invalidate the current route immediately', async () => {
  const cases = [
    { draftId: 'origin-changed', contextKey: 'same-discovery' },
    { draftId: 'destination-changed', contextKey: 'same-discovery' },
    { draftId: 'selection-changed', contextKey: 'same-discovery' },
    { draftId: 'selection-order-changed', contextKey: 'same-discovery' },
    { draftId: 'candidate-disappeared', contextKey: 'same-discovery' },
    { draftId: 'draft-current', contextKey: 'discovery-replaced' },
    { draftId: null, contextKey: 'discovery-failed' }
  ];

  for (const changedContext of cases) {
    const pending = deferred<MultiWaypointRoutingResult>();
    let signal: AbortSignal | undefined;
    let state: MultiWaypointRoutingState = { status: 'idle' };
    const controller = new MultiWaypointRoutingController(
      (nextState) => { state = nextState; },
      (_draft, _requestId, requestSignal) => {
        signal = requestSignal;
        return pending.promise;
      }
    );
    controller.start(draft('draft-current'), 'same-discovery');
    assert.equal(isMultiWaypointRoutingStateCurrent(state, 'draft-current', 'same-discovery'), true);

    controller.invalidateIfContextChanged(
      changedContext.draftId,
      changedContext.contextKey
    );
    assert.equal(signal?.aborted, true);
    assert.deepEqual(state, { status: 'idle' });

    pending.reject(new Error('stale failure'));
    await nextTurn();
    assert.deepEqual(state, { status: 'idle' });
  }
});

test('a failed recalculation does not retain a previous successful result', async () => {
  const pending = deferred<MultiWaypointRoutingResult>();
  let calls = 0;
  let state: MultiWaypointRoutingState = { status: 'idle' };
  const controller = new MultiWaypointRoutingController(
    (nextState) => { state = nextState; },
    (_draft, requestId) => {
      calls += 1;
      return calls === 1
        ? Promise.resolve(result(requestId))
        : pending.promise;
    }
  );

  controller.start(draft('draft-same'), 'context-same');
  await nextTurn();
  assert.equal(state.status, 'success');

  controller.start(draft('draft-same'), 'context-same');
  assert.equal(state.status, 'loading');
  pending.reject(new Error('provider failed'));
  await nextTurn();
  assert.equal(state.status, 'error');
  if (state.status === 'error') {
    assert.equal(state.message, 'provider failed');
    assert.equal('result' in state, false);
  }
});

test('disposal aborts a pending request and ignores a late completion', async () => {
  const pending = deferred<MultiWaypointRoutingResult>();
  let signal: AbortSignal | undefined;
  let state: MultiWaypointRoutingState = { status: 'idle' };
  const controller = new MultiWaypointRoutingController(
    (nextState) => { state = nextState; },
    (_draft, _requestId, requestSignal) => {
      signal = requestSignal;
      return pending.promise;
    }
  );

  controller.start(draft('draft-dispose'), 'context-dispose');
  controller.dispose();
  assert.equal(signal?.aborted, true);
  pending.resolve(result('multi-route-1'));
  await nextTurn();
  assert.equal(state.status, 'loading');
});
