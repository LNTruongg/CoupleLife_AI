import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { RoutePoiCandidate } from '../src/services/routePoiTypes.ts';
import {
  createRoutePoiCandidateSelectionIds,
  createRoutePoiMarkerKey,
  createRoutePoiSelectionCandidates,
  createRoutePoiSelectionState,
  deselectRoutePoi,
  getSelectedRoutePois,
  reconcileRoutePoiSelection,
  resetRoutePoiSelection,
  selectRoutePoi,
  toggleRoutePoiSelection
} from '../src/services/routePoiSelection.ts';

function candidate(overrides: Partial<RoutePoiCandidate> = {}): RoutePoiCandidate {
  return {
    poi_id: 'place-one',
    name: 'Cafe One',
    latitude: 10.77,
    longitude: 106.7,
    distance_to_route_meters: 125,
    nearest_route_coordinate: [106.7, 10.77],
    nearest_segment_index: 0,
    ...overrides
  };
}

function createState(candidates: readonly RoutePoiCandidate[]) {
  return createRoutePoiSelectionState(createRoutePoiSelectionCandidates(candidates));
}

test('selects and deselects only candidates belonging to the current result', () => {
  const state = createState([candidate(), candidate({ poi_id: 'place-two', name: 'Cafe Two' })]);
  const [first, second] = state.candidates;
  assert.ok(first);
  assert.ok(second);

  const selected = selectRoutePoi(state, first.selectionId);
  assert.deepEqual(selected.selectedIds, [first.selectionId]);
  assert.equal(selectRoutePoi(selected, first.selectionId), selected);
  assert.equal(selectRoutePoi(selected, 'not-in-results'), selected);

  const deselected = deselectRoutePoi(selected, first.selectionId);
  assert.deepEqual(deselected.selectedIds, []);
  assert.equal(deselectRoutePoi(deselected, first.selectionId), deselected);
});

test('toggles selection and returns candidates in selection order', () => {
  const state = createState([
    candidate({ poi_id: 'place-one' }),
    candidate({ poi_id: 'place-two', name: 'Cafe Two' })
  ]);
  const [first, second] = state.candidates;
  assert.ok(first);
  assert.ok(second);

  const firstSelected = toggleRoutePoiSelection(state, first.selectionId);
  const bothSelected = toggleRoutePoiSelection(firstSelected, second.selectionId);
  assert.deepEqual(getSelectedRoutePois(bothSelected), [first, second]);

  const firstRemoved = toggleRoutePoiSelection(bothSelected, first.selectionId);
  assert.deepEqual(getSelectedRoutePois(firstRemoved), [second]);
  assert.equal(toggleRoutePoiSelection(firstRemoved, 'unknown'), firstRemoved);
});

test('distinguishes reused POI ids by candidate data without relying on list indexes', () => {
  const near = candidate({ latitude: 10.77, name: 'Cafe One' });
  const far = candidate({ latitude: 10.78, name: 'Cafe Two' });
  const ids = createRoutePoiCandidateSelectionIds([near, far]);
  const reversedIds = createRoutePoiCandidateSelectionIds([far, near]);

  assert.ok(ids[0]);
  assert.ok(ids[1]);
  assert.notEqual(ids[0], ids[1]);
  assert.deepEqual(reversedIds, [ids[1], ids[0]]);
  assert.notEqual(createRoutePoiMarkerKey(near), createRoutePoiMarkerKey(far));
});

test('treats identical duplicate records as one selectable stop', () => {
  const duplicate = candidate();
  const ids = createRoutePoiCandidateSelectionIds([duplicate, { ...duplicate }]);
  assert.ok(ids[0]);
  assert.ok(ids[1]);
  assert.equal(ids[0], ids[1]);

  const state = createState([duplicate, { ...duplicate }]);
  assert.equal(state.candidates.length, 1);
  const selected = selectRoutePoi(state, state.candidates[0]!.selectionId);
  assert.deepEqual(getSelectedRoutePois(selected).map(({ selectionId }) => selectionId), [ids[0]]);
});

test('shares the physical marker for the same POI id and coordinates', () => {
  const first = candidate({ name: 'Cafe One' });
  const duplicate = candidate({ name: 'Cafe One alias' });
  assert.equal(createRoutePoiMarkerKey(first), createRoutePoiMarkerKey(duplicate));
});

test('rejects invalid coordinates and malformed required stop data', () => {
  const invalidCandidates = [
    { ...candidate(), latitude: Number.NaN },
    { ...candidate(), longitude: 181 },
    { ...candidate(), nearest_route_coordinate: [10, 91] },
    { ...candidate(), nearest_segment_index: -1 },
    { ...candidate(), distance_to_route_meters: Number.POSITIVE_INFINITY }
  ];
  assert.deepEqual(createRoutePoiCandidateSelectionIds(invalidCandidates), [
    null,
    null,
    null,
    null,
    null
  ]);
  assert.deepEqual(createRoutePoiSelectionCandidates(invalidCandidates), []);
  assert.deepEqual(createRoutePoiSelectionState([{
    selectionId: 'malformed',
    candidate: candidate({ latitude: Number.NaN })
  }]).candidates, []);
  const state = createRoutePoiSelectionState([]);
  assert.equal(selectRoutePoi(state, 'invalid'), state);
});

test('reconciles changed results while preserving order and removing disappeared candidates', () => {
  const original = [
    candidate({ poi_id: 'place-one' }),
    candidate({ poi_id: 'place-two', name: 'Cafe Two' }),
    candidate({ poi_id: 'place-three', name: 'Cafe Three' })
  ];
  const initialState = createState(original);
  const [first, second, third] = initialState.candidates;
  assert.ok(first);
  assert.ok(second);
  assert.ok(third);

  const selected = selectRoutePoi(
    selectRoutePoi(initialState, first.selectionId),
    third.selectionId
  );
  const updatedState = reconcileRoutePoiSelection(
    selected,
    createRoutePoiSelectionCandidates([original[2]!, original[0]!, candidate({ poi_id: 'new' })])
  );

  assert.deepEqual(updatedState.selectedIds, [first.selectionId, third.selectionId]);
  assert.deepEqual(getSelectedRoutePois(updatedState), [first, third]);

  const removedState = reconcileRoutePoiSelection(
    updatedState,
    createRoutePoiSelectionCandidates([original[0]!])
  );
  assert.deepEqual(removedState.selectedIds, [first.selectionId]);
});

test('does not resurrect a removed selection and resets cleanly for route changes', () => {
  const place = candidate();
  const state = createState([place]);
  const selected = selectRoutePoi(state, state.candidates[0]!.selectionId);
  const removed = reconcileRoutePoiSelection(selected, []);
  const reappeared = reconcileRoutePoiSelection(
    removed,
    createRoutePoiSelectionCandidates([place])
  );

  assert.deepEqual(removed.selectedIds, []);
  assert.deepEqual(reappeared.selectedIds, []);
  assert.deepEqual(resetRoutePoiSelection(), { candidates: [], selectedIds: [] });
  assert.deepEqual(createState([]).selectedIds, []);
});
