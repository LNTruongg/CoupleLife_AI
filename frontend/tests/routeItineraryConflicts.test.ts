import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  analyzeAndProposeItineraryAdjustments,
  analyzeItineraryConflicts
} from '../src/services/routeItineraryConflicts.ts';
import { generateRouteItineraryPlan } from '../src/services/routeItineraryPlanning.ts';
import type { RouteItineraryDraft } from '../src/services/routeItinerary.ts';
import type { RoutePoiCandidate } from '../src/services/routePoiTypes.ts';
import type { RoutingResult } from '../src/services/routingTypes.ts';

const route: RoutingResult = {
  origin: { latitude: 10.77, longitude: 106.70 },
  destination: { latitude: 10.80, longitude: 106.73 },
  geometry: { type: 'LineString', coordinates: [[106.70, 10.77], [106.73, 10.80]] },
  distance_meters: 5000,
  duration_seconds: 1200,
  provider: { name: 'OSRM', profile: 'driving' }
};

function candidate(id: string, openingHours: string | null = '08:00-22:00'): RoutePoiCandidate {
  return {
    poi_id: id,
    name: id,
    category: 'Cafe',
    latitude: 10.78,
    longitude: 106.71,
    opening_hours: openingHours,
    price_min: 10000,
    price_max: 20000
  };
}

function draft(ids: string[]): RouteItineraryDraft {
  const pois = ids.map((id, index) => ({
    id: `poi:${id}`,
    stopType: 'poi' as const,
    coordinate: { latitude: 10.78 + index * 0.005, longitude: 106.71 + index * 0.005 },
    name: id,
    category: 'Cafe',
    address: null,
    sourcePoiId: id,
    selectionId: id,
    selectionOrder: index + 1,
    itineraryOrder: index + 2
  }));
  return {
    kind: 'route-itinerary-draft',
    id: `draft:${ids.join(',')}`,
    stops: [
      { id: 'origin', stopType: 'origin', coordinate: route.origin, name: 'Origin', itineraryOrder: 1 },
      ...pois,
      { id: 'destination', stopType: 'destination', coordinate: route.destination, name: 'Destination', itineraryOrder: pois.length + 2 }
    ],
    selectedPoiCount: pois.length,
    validation: { status: 'valid', issues: [] }
  };
}

function inputs(ids: string[], hours: number | null = 3, openingHours = '08:00-22:00') {
  const candidates = ids.map((id) => candidate(id, openingHours));
  return {
    draft: draft(ids),
    candidatesById: new Map(candidates.map((item) => [item.poi_id!, item] as const)),
    multiWaypointState: { status: 'idle' as const },
    fallbackRoute: route,
    startTime: '18:00',
    availableDurationHours: hours,
    configuredBudgetVnd: 500000,
    partySize: 2,
    customVisitDurations: {},
    orderingMode: 'auto' as const,
    revisionKey: 'revision-1'
  };
}

test('detects available-time conflict and generates validated adjustment proposals', () => {
  const analysis = analyzeAndProposeItineraryAdjustments(inputs(['a'], 1));
  assert.ok(analysis.conflicts.some((conflict) => conflict.type === 'available_time'));
  assert.ok(analysis.proposals.some((proposal) => proposal.type === 'reduce_visit_duration'));
  assert.ok(analysis.proposals.some((proposal) => proposal.type === 'keep_current'));
  assert.ok(analysis.proposals.every((proposal) => proposal.baseRevision === 'revision-1'));
  assert.ok(analysis.proposals.every((proposal) => proposal.resolvesConflict === (proposal.remainingConflictIds.length === 0 && proposal.type !== 'keep_current')));
});

test('detects confirmed opening-hours conflicts but not unknown hours as closures', () => {
  const closedInputs = inputs(['closed'], 3, '08:00-09:00');
  const closedPlan = generateRouteItineraryPlan(closedInputs);
  assert.equal(analyzeItineraryConflicts(closedPlan, closedInputs.draft)[0]?.type, 'opening_hours');

  const unknownInputs = inputs(['unknown'], 3, 'hours vary');
  const unknownPlan = generateRouteItineraryPlan(unknownInputs);
  assert.equal(analyzeItineraryConflicts(unknownPlan, unknownInputs.draft).some((conflict) => conflict.type === 'opening_hours'), false);
});

test('reports approximate travel as uncertainty without treating the origin leg as a conflict', () => {
  const testInputs = inputs(['a']);
  const plan = generateRouteItineraryPlan(testInputs);
  const conflicts = analyzeItineraryConflicts(plan, testInputs.draft);
  assert.ok(conflicts.filter((conflict) => conflict.type === 'travel_uncertainty').length >= 1);
  assert.equal(conflicts.some((conflict) => conflict.stopId === 'origin'), false);
});

test('invalid draft produces one invalid-input conflict and no misleading proposals', () => {
  const testInputs = inputs(['a']);
  const invalidDraft = { ...testInputs.draft, validation: { status: 'invalid' as const, issues: [] } };
  const plan = generateRouteItineraryPlan({ ...testInputs, draft: invalidDraft });
  const conflicts = analyzeItineraryConflicts(plan, invalidDraft);
  assert.deepEqual(conflicts.map((conflict) => conflict.type), ['invalid_input']);
});

test('manual ordering produces an explicit reorder proposal without changing the draft', () => {
  const testInputs = { ...inputs(['a', 'b']), orderingMode: 'manual' as const };
  testInputs.candidatesById.set('a', { ...candidate('a'), latitude: 10.795, longitude: 106.725 });
  testInputs.candidatesById.set('b', { ...candidate('b'), latitude: 10.775, longitude: 106.705 });
  const originalOrder = testInputs.draft.stops
    .filter((stop) => stop.stopType === 'poi')
    .map((stop) => stop.selectionId);
  const analysis = analyzeAndProposeItineraryAdjustments(testInputs);
  assert.ok(analysis.proposals.some((proposal) => proposal.type === 'reorder_stops'));
  assert.deepEqual(
    testInputs.draft.stops.filter((stop) => stop.stopType === 'poi').map((stop) => stop.selectionId),
    originalOrder
  );
});
