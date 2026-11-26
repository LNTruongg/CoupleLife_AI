import assert from 'node:assert/strict';
import { test } from 'node:test';
import { HCM_LOCATIONS, removeVietnameseDiacritics } from '../src/data/hcmLocations.ts';
import {
  createSelectedTripLocation,
} from '../src/components/itinerary/locationResolution.ts';
import {
  createRoutePoiSelectionCandidates,
  createRoutePoiSelectionState,
  deselectRoutePoi,
  selectRoutePoi,
} from '../src/services/routePoiSelection.ts';
import {
  createRouteItineraryDraft,
} from '../src/services/routeItinerary.ts';
import {
  generateRouteItineraryPlan,
} from '../src/services/routeItineraryPlanning.ts';
import {
  optimizeIntermediateStops,
} from '../src/services/routeItineraryOptimizer.ts';
import type { RoutePoiCandidate } from '../src/services/routePoiTypes.ts';
import type { RoutingResult } from '../src/services/routingTypes.ts';

function location(id: string) {
  const found = HCM_LOCATIONS.find((item) => item.id === id);
  assert.ok(found, `Expected location ${id}`);
  return found;
}

const originLoc = location('landmark-diamond-plaza');
const destLoc = location('landmark-dinh-doc-lap');

const mockOrigin = createSelectedTripLocation(originLoc);
const mockDestination = createSelectedTripLocation(destLoc);

const mockFallbackRoute: RoutingResult = {
  origin: { latitude: originLoc.latitude, longitude: originLoc.longitude },
  destination: { latitude: destLoc.latitude, longitude: destLoc.longitude },
  geometry: {
    type: 'LineString',
    coordinates: [
      [originLoc.longitude, originLoc.latitude],
      [destLoc.longitude, destLoc.latitude],
    ],
  },
  distance_meters: 1200,
  duration_seconds: 600,
  provider: { name: 'OSRM', profile: 'driving' },
};

const routeRequestKey = JSON.stringify([
  mockFallbackRoute.origin.latitude,
  mockFallbackRoute.origin.longitude,
  mockFallbackRoute.destination.latitude,
  mockFallbackRoute.destination.longitude,
]);

const discoveryKey = JSON.stringify([
  routeRequestKey,
  mockFallbackRoute.geometry,
  null,
]);

const candidate1: RoutePoiCandidate = {
  poi_id: 'poi-1',
  name: 'Quán Steak House',
  category: 'Nhà hàng',
  latitude: 10.778,
  longitude: 106.699,
  distance_to_route_meters: 100,
  route_progress: 0.3,
  nearest_route_coordinate: [106.699, 10.778],
  nearest_segment_index: 0,
  price_min: 300000,
  price_max: 500000,
  opening_hours: '10:00 - 22:00',
};

const candidate2: RoutePoiCandidate = {
  poi_id: 'poi-2',
  name: 'Quán Cafe View Đẹp',
  category: 'Café/Dessert',
  latitude: 10.777,
  longitude: 106.698,
  distance_to_route_meters: 80,
  route_progress: 0.6,
  nearest_route_coordinate: [106.698, 10.777],
  nearest_segment_index: 0,
  price_min: 50000,
  price_max: 90000,
  opening_hours: '07:00 - 23:00',
};

function makeDiscovery(candidates: RoutePoiCandidate[]) {
  return {
    status: 'success' as const,
    requestKey: discoveryKey,
    response: {
      candidates,
      candidate_count: candidates.length,
      corridor_radius_meters: 500,
      ranking: {
        method: 'default',
        personalization_available: false,
        preference_signals: [],
        weights: {},
        distance_measure: 'straight_line_to_route' as const,
        skipped_invalid_candidate_count: 0,
      },
    },
  };
}

test('AI recommendation accept remove_stop: deselects stop and updates draft sequence', () => {
  const candidates = [candidate1, candidate2];
  const selectionCandidates = createRoutePoiSelectionCandidates(candidates);
  const initialSelection = selectRoutePoi(
    selectRoutePoi(createRoutePoiSelectionState(selectionCandidates), selectionCandidates[0].selectionId),
    selectionCandidates[1].selectionId
  );

  assert.equal(initialSelection.selectedIds.length, 2);

  // User accepts remove_stop for candidate1
  const updatedSelection = deselectRoutePoi(initialSelection, selectionCandidates[0].selectionId);
  assert.equal(updatedSelection.selectedIds.length, 1);
  assert.equal(updatedSelection.selectedIds[0], selectionCandidates[1].selectionId);

  // Draft rebuilding reflects single stop
  const draft = createRouteItineraryDraft({
    origin: mockOrigin,
    destination: mockDestination,
    route: mockFallbackRoute,
    routeRequestKey,
    expectedDiscoveryRequestKey: discoveryKey,
    discovery: makeDiscovery(candidates),
    selection: updatedSelection,
  });

  assert.equal(draft.selectedPoiCount, 1);
  assert.equal(draft.stops.length, 3); // origin, poi-2, destination
  assert.equal(draft.stops[1].name, 'Quán Cafe View Đẹp');
});

test('AI recommendation accept replace_stop: swaps target with candidate along route', () => {
  const candidates = [candidate1, candidate2];
  const selectionCandidates = createRoutePoiSelectionCandidates(candidates);
  const initialSelection = selectRoutePoi(
    createRoutePoiSelectionState(selectionCandidates),
    selectionCandidates[0].selectionId // candidate1 selected
  );

  // User accepts replace_stop: swap candidate1 with candidate2
  const withoutOld = deselectRoutePoi(initialSelection, selectionCandidates[0].selectionId);
  const withNew = selectRoutePoi(withoutOld, selectionCandidates[1].selectionId);

  assert.equal(withNew.selectedIds.length, 1);
  assert.equal(withNew.selectedIds[0], selectionCandidates[1].selectionId);

  const draft = createRouteItineraryDraft({
    origin: mockOrigin,
    destination: mockDestination,
    route: mockFallbackRoute,
    routeRequestKey,
    expectedDiscoveryRequestKey: discoveryKey,
    discovery: makeDiscovery(candidates),
    selection: withNew,
  });

  assert.equal(draft.selectedPoiCount, 1);
  assert.equal(draft.stops[1].name, 'Quán Cafe View Đẹp');
});

test('AI recommendation accept adjust_duration: recalculates timeline plan', () => {
  const candidates = [candidate1];
  const selectionCandidates = createRoutePoiSelectionCandidates(candidates);
  const initialSelection = selectRoutePoi(
    createRoutePoiSelectionState(selectionCandidates),
    selectionCandidates[0].selectionId
  );

  const draft = createRouteItineraryDraft({
    origin: mockOrigin,
    destination: mockDestination,
    route: mockFallbackRoute,
    routeRequestKey,
    expectedDiscoveryRequestKey: discoveryKey,
    discovery: makeDiscovery(candidates),
    selection: initialSelection,
  });

  const candidatesById = new Map([[selectionCandidates[0].selectionId, candidate1]]);

  // Initial plan with default category duration (Nhà hàng = 90 mins)
  const initialPlan = generateRouteItineraryPlan({
    draft,
    candidatesById,
    multiWaypointState: { status: 'idle' },
    fallbackRoute: mockFallbackRoute,
    startTime: '18:00',
    availableDurationHours: 2,
    configuredBudgetVnd: 500000,
    partySize: 2,
    customVisitDurations: {},
  });

  // User accepts adjust_duration: change visit to 30 mins
  const adjustedPlan = generateRouteItineraryPlan({
    draft,
    candidatesById,
    multiWaypointState: { status: 'idle' },
    fallbackRoute: mockFallbackRoute,
    startTime: '18:00',
    availableDurationHours: 2,
    configuredBudgetVnd: 500000,
    partySize: 2,
    customVisitDurations: { [selectionCandidates[0].selectionId]: 30 },
  });

  assert.equal(adjustedPlan.summary.totalVisitMinutes, 30);
  assert(adjustedPlan.summary.totalDurationMinutes < initialPlan.summary.totalDurationMinutes);
});

test('AI recommendation accept reorder_stops: runs stop optimizer and preserves stops', () => {
  const selectionCandidates = createRoutePoiSelectionCandidates([candidate1, candidate2]);
  // Selected in reverse progression: candidate2 (progression 0.6) then candidate1 (progression 0.3)
  const reverseSelection = [selectionCandidates[1].selectionId, selectionCandidates[0].selectionId];

  const originCoord = { latitude: originLoc.latitude, longitude: originLoc.longitude };
  const destCoord = { latitude: destLoc.latitude, longitude: destLoc.longitude };

  const result = optimizeIntermediateStops(reverseSelection, selectionCandidates, originCoord, destCoord);

  assert.equal(result.changed, true);
  assert.deepEqual(result.optimizedIds, [selectionCandidates[0].selectionId, selectionCandidates[1].selectionId]);
});

test('AI recommendation accept add_stop: injects supplemental candidate into pool and updates draft', () => {
  const candidates = [candidate1];
  const baseSelectionCandidates = createRoutePoiSelectionCandidates(candidates);

  // Supplemental AI Candidate (e.g., Tiệm Chè Thái Kiki)
  const aiCandidate: RoutePoiCandidate = {
    poi_id: 'r_8172671c7bce',
    name: 'Tiệm Chè Thái Kiki - Chợ Cầu Muối',
    category: 'Quán ăn',
    latitude: 10.7612,
    longitude: 106.6961,
    distance_to_route_meters: 560,
    route_progress: 0.5,
    nearest_route_coordinate: [106.6961, 10.7612],
    nearest_segment_index: 0,
    price_min: 25000,
    price_max: 45000,
    opening_hours: '10:00 - 22:00',
  };

  const extraSelectionCandidates = createRoutePoiSelectionCandidates([aiCandidate]);
  const allSelectionCandidates = [...baseSelectionCandidates, ...extraSelectionCandidates];

  const selectionWithAiStop = selectRoutePoi(
    createRoutePoiSelectionState(allSelectionCandidates),
    extraSelectionCandidates[0].selectionId
  );

  assert.equal(selectionWithAiStop.selectedIds.length, 1);
  assert.equal(selectionWithAiStop.selectedIds[0], extraSelectionCandidates[0].selectionId);

  const draft = createRouteItineraryDraft({
    origin: mockOrigin,
    destination: mockDestination,
    route: mockFallbackRoute,
    routeRequestKey,
    expectedDiscoveryRequestKey: discoveryKey,
    discovery: makeDiscovery([candidate1, aiCandidate]),
    selection: selectionWithAiStop,
  });

  assert.equal(draft.selectedPoiCount, 1);
  assert.equal(draft.stops.length, 3);
  assert.equal(draft.stops[1].name, 'Tiệm Chè Thái Kiki - Chợ Cầu Muối');
});

test('Search bar filtering logic with removeVietnameseDiacritics', () => {
  const candidates: RoutePoiCandidate[] = [
    {
      poi_id: 'r_1',
      name: 'Tiệm Chè Thái Kiki - Chợ Cầu Muối',
      category: 'Quán ăn',
      address: 'Chợ Cầu Muối, Cô Giang',
      district: 'Quận 1',
      latitude: 10.761,
      longitude: 106.696,
      distance_to_route_meters: 200,
      route_progress: 0.4,
      nearest_route_coordinate: [106.696, 10.761],
      nearest_segment_index: 0,
    },
    {
      poi_id: 'r_2',
      name: 'Bánh Canh Cua Út Thảo - Lê Thánh Tôn',
      category: 'Nhà hàng',
      address: 'Lê Thánh Tôn, Bến Thành',
      district: 'Quận 1',
      latitude: 10.772,
      longitude: 106.698,
      distance_to_route_meters: 150,
      route_progress: 0.5,
      nearest_route_coordinate: [106.698, 10.772],
      nearest_segment_index: 0,
    },
  ];

  const filter = (searchQuery: string) => {
    const q = removeVietnameseDiacritics(searchQuery);
    if (!q) return candidates;
    return candidates.filter((c) => {
      const name = removeVietnameseDiacritics(c.name || '');
      const cat = removeVietnameseDiacritics(c.category || '');
      const addr = removeVietnameseDiacritics(c.address || '');
      const dist = removeVietnameseDiacritics(c.district || '');
      return name.includes(q) || cat.includes(q) || addr.includes(q) || dist.includes(q);
    });
  };

  // 1. Search 'che' (no diacritics) matches 'Tiệm Chè Thái Kiki'
  assert.equal(filter('che').length, 1);
  assert.equal(filter('che')[0].poi_id, 'r_1');

  // 2. Search 'chè' (with diacritics) matches 'Tiệm Chè Thái Kiki'
  assert.equal(filter('chè').length, 1);
  assert.equal(filter('chè')[0].poi_id, 'r_1');

  // 3. Search 'banh canh' matches 'Bánh Canh Cua Út Thảo'
  assert.equal(filter('banh canh').length, 1);
  assert.equal(filter('banh canh')[0].poi_id, 'r_2');

  // 4. Search 'út thảo' matches 'Bánh Canh Cua Út Thảo'
  assert.equal(filter('út thảo').length, 1);

  // 5. Empty search returns full list in original ranking order
  assert.equal(filter('').length, 2);
  assert.equal(filter('')[0].poi_id, 'r_1');
  assert.equal(filter('')[1].poi_id, 'r_2');

  // 6. Non-matching search returns 0
  assert.equal(filter('pizza hải sản').length, 0);
});

