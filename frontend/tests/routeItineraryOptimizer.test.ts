import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  computeTourDistanceMeters,
  haversineDistanceMeters,
  optimizeIntermediateStops,
  reorderSelectedStopIds
} from '../src/services/routeItineraryOptimizer.ts';
import type { RoutePoiSelectionCandidate } from '../src/services/routePoiSelection.ts';
import type { RouteCoordinate } from '../src/services/routingTypes.ts';

const origin: RouteCoordinate = { latitude: 10.77, longitude: 106.69 };
const destination: RouteCoordinate = { latitude: 10.82, longitude: 106.74 };

function makeCandidate(
  selectionId: string,
  latitude: number,
  longitude: number,
  routeProgress: number,
  nearestSegmentIndex = 0
): RoutePoiSelectionCandidate {
  return {
    selectionId,
    candidate: {
      poi_id: selectionId,
      name: `Place ${selectionId}`,
      latitude,
      longitude,
      distance_to_route_meters: 50,
      nearest_route_coordinate: [longitude, latitude],
      nearest_segment_index: nearestSegmentIndex,
      route_progress: routeProgress
    }
  };
}

test('returns unchanged when 0 or 1 intermediate stop', () => {
  const result0 = optimizeIntermediateStops([], [], origin, destination);
  assert.equal(result0.changed, false);
  assert.deepEqual(result0.optimizedIds, []);

  const c1 = makeCandidate('poi-1', 10.78, 106.70, 0.2);
  const result1 = optimizeIntermediateStops(['poi-1'], [c1], origin, destination);
  assert.equal(result1.changed, false);
  assert.deepEqual(result1.optimizedIds, ['poi-1']);
});

test('manual reorder moves only the requested selected stop and preserves all ids', () => {
  assert.deepEqual(
    reorderSelectedStopIds(['a', 'b', 'c'], 'c', 'a'),
    ['c', 'a', 'b']
  );
  assert.deepEqual(
    reorderSelectedStopIds(['a', 'b', 'c'], 'a', 'c'),
    ['b', 'a', 'c']
  );
  assert.deepEqual(
    reorderSelectedStopIds(['a', 'b', 'c'], 'a', 'c', true),
    ['b', 'c', 'a']
  );
  assert.equal(reorderSelectedStopIds(['a', 'b'], 'missing', 'b'), null);
});

test('preserves all selected stops with zero loss and zero duplication', () => {
  const c1 = makeCandidate('poi-1', 10.78, 106.70, 0.2);
  const c2 = makeCandidate('poi-2', 10.79, 106.71, 0.4);
  const c3 = makeCandidate('poi-3', 10.80, 106.72, 0.7);

  const selectedIds = ['poi-3', 'poi-1', 'poi-2'];
  const candidates = [c1, c2, c3];

  const result = optimizeIntermediateStops(selectedIds, candidates, origin, destination);

  assert.equal(result.optimizedIds.length, 3);
  assert.equal(new Set(result.optimizedIds).size, 3);
  assert.ok(result.optimizedIds.includes('poi-1'));
  assert.ok(result.optimizedIds.includes('poi-2'));
  assert.ok(result.optimizedIds.includes('poi-3'));
});

test('reorders reverse-selected stops into optimal progression order from A to B', () => {
  // Candidate 1: 20% along route
  // Candidate 2: 50% along route
  // Candidate 3: 80% along route
  const c1 = makeCandidate('stop-early', 10.78, 106.70, 0.2);
  const c2 = makeCandidate('stop-mid', 10.795, 106.715, 0.5);
  const c3 = makeCandidate('stop-late', 10.81, 106.73, 0.8);

  // User selected in reverse order: late -> early -> mid
  const selectedIds = ['stop-late', 'stop-early', 'stop-mid'];
  const candidates = [c1, c2, c3];

  const result = optimizeIntermediateStops(selectedIds, candidates, origin, destination);

  assert.equal(result.changed, true);
  assert.deepEqual(result.optimizedIds, ['stop-early', 'stop-mid', 'stop-late']);
  assert.ok(result.optimizedDistanceMeters <= result.originalDistanceMeters);
});

test('is strictly deterministic for identical inputs', () => {
  const c1 = makeCandidate('p1', 10.78, 106.70, 0.3);
  const c2 = makeCandidate('p2', 10.79, 106.71, 0.6);
  const c3 = makeCandidate('p3', 10.80, 106.72, 0.4);
  const c4 = makeCandidate('p4', 10.81, 106.73, 0.85);

  const selected = ['p4', 'p1', 'p2', 'p3'];
  const candidates = [c1, c2, c3, c4];

  const run1 = optimizeIntermediateStops(selected, candidates, origin, destination);
  const run2 = optimizeIntermediateStops(selected, candidates, origin, destination);

  assert.deepEqual(run1.optimizedIds, run2.optimizedIds);
  assert.equal(run1.optimizedDistanceMeters, run2.optimizedDistanceMeters);
});

test('keeps order unchanged when stops are already in optimal order', () => {
  const c1 = makeCandidate('p1', 10.78, 106.70, 0.2);
  const c2 = makeCandidate('p2', 10.79, 106.71, 0.5);
  const c3 = makeCandidate('p3', 10.80, 106.72, 0.8);

  const selected = ['p1', 'p2', 'p3'];
  const result = optimizeIntermediateStops(selected, [c1, c2, c3], origin, destination);

  assert.equal(result.changed, false);
  assert.deepEqual(result.optimizedIds, ['p1', 'p2', 'p3']);
});

test('2-opt removes crossing detour edges between intermediate waypoints', () => {
  // Create crossing stops:
  // p1 is near route, p2 is far right, p3 is far left but earlier in lat, etc.
  const p1 = makeCandidate('p1', 10.78, 106.70, 0.2);
  const p2 = makeCandidate('p2', 10.79, 106.73, 0.4);
  const p3 = makeCandidate('p3', 10.80, 106.69, 0.6);
  const p4 = makeCandidate('p4', 10.81, 106.72, 0.8);

  // Bad zigzag order: p1 -> p4 -> p2 -> p3
  const badOrder = ['p1', 'p4', 'p2', 'p3'];
  const result = optimizeIntermediateStops(badOrder, [p1, p2, p3, p4], origin, destination);

  assert.equal(result.changed, true);
  assert.ok(result.optimizedDistanceMeters < result.originalDistanceMeters);
});
