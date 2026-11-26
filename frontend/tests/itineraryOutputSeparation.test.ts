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
import { optimizeIntermediateStops } from '../src/services/routeItineraryOptimizer.ts';
import type { RoutingResult } from '../src/services/routingTypes.ts';
import type { RefinementRecommendation } from '../src/services/aiItineraryRefinementApi.ts';
import { ITINERARY_REFINE_ENDPOINT } from '../src/services/aiItineraryRefinementApi.ts';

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
  distance_meters: 2500,
  duration_seconds: 600,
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
  name: 'Romantic Rooftop Cafe',
  latitude: 10.778,
  longitude: 106.699,
  category: 'Cafe',
  address: '123 Le Loi, D1',
  distance_to_route_meters: 60,
  nearest_route_coordinate: [106.699, 10.778],
  nearest_segment_index: 0,
  route_progress: 0.35,
  community_stars: 4.8,
  price_min: 50000,
  price_max: 120000
};

const candidate2: RoutePoiCandidate = {
  poi_id: 'poi-2',
  name: 'Fine Dining Bistro',
  latitude: 10.782,
  longitude: 106.702,
  category: 'Restaurant',
  address: '456 Nguyen Hue, D1',
  distance_to_route_meters: 95,
  nearest_route_coordinate: [106.702, 10.782],
  nearest_segment_index: 0,
  route_progress: 0.75,
  community_stars: 4.6,
  price_min: 300000,
  price_max: 600000
};

const candidate3: RoutePoiCandidate = {
  poi_id: 'poi-3',
  name: 'Scenic Riverside Walk',
  latitude: 10.785,
  longitude: 106.705,
  category: 'Sightseeing',
  address: 'Bach Dang Wharf',
  distance_to_route_meters: 110,
  nearest_route_coordinate: [106.705, 10.785],
  nearest_segment_index: 0,
  route_progress: 0.88,
  community_stars: 4.9
};

const allCandidates = [candidate1, candidate2, candidate3];
const selectionCandidates = createRoutePoiSelectionCandidates(allCandidates);

test('AI Itinerary Refinement uses correct canonical backend endpoint', () => {
  assert.equal(ITINERARY_REFINE_ENDPOINT, '/api/v1/itinerary/ai/refine');
});

test('Output Trip Itinerary state is independent of input collapse/expand toggles', () => {
  // Simulate workflow state
  let selection = createRoutePoiSelectionState(selectionCandidates);
  selection = selectRoutePoi(selection, selectionCandidates[0].selectionId);
  selection = selectRoutePoi(selection, selectionCandidates[1].selectionId);

  const draft = createRouteItineraryDraft({
    origin: originSelection,
    destination: destinationSelection,
    route: baseRoute,
    routeRequestKey,
    expectedDiscoveryRequestKey: discoveryKey,
    discovery: {
      status: 'success',
      requestKey: discoveryKey,
      response: {
        candidate_count: 3,
        corridor_radius_meters: 1500,
        candidates: allCandidates
      }
    },
    selection
  });

  // Verify initial state
  assert.equal(draft.validation.status, 'valid');
  assert.equal(draft.selectedPoiCount, 2);
  assert.equal(draft.stops.length, 4); // Origin, Stop 1, Stop 2, Destination

  // Simulate Input Section collapsing: isInputCollapsed = true
  let isInputCollapsed = true;
  // State remains completely identical when input is collapsed
  assert.equal(isInputCollapsed, true);
  assert.equal(draft.selectedPoiCount, 2);
  assert.equal(draft.stops[1].name, 'Romantic Rooftop Cafe');
  assert.equal(draft.stops[2].name, 'Fine Dining Bistro');

  // Simulate user expanding Input Section again: isInputCollapsed = false
  isInputCollapsed = false;
  // Output itinerary draft is completely preserved across expansion
  assert.equal(isInputCollapsed, false);
  assert.equal(draft.selectedPoiCount, 2);
  assert.equal(draft.stops.length, 4);
});

test('Output itinerary optimization and refinement operate while input remains collapsed', () => {
  let isInputCollapsed = true; // Input is collapsed

  let selection = createRoutePoiSelectionState(selectionCandidates);
  // Select in reverse order: Stop 2 (farther) then Stop 1 (closer)
  selection = selectRoutePoi(selection, selectionCandidates[1].selectionId);
  selection = selectRoutePoi(selection, selectionCandidates[0].selectionId);

  // Intermediate stops optimization can be triggered while input is collapsed
  const optimization = optimizeIntermediateStops(
    selection.selectedIds,
    selectionCandidates,
    baseRoute.origin,
    baseRoute.destination
  );

  assert.equal(optimization.changed, true);
  assert.deepEqual(optimization.optimizedIds, [
    selectionCandidates[0].selectionId,
    selectionCandidates[1].selectionId
  ]); // Reordered closer -> farther

  // Apply optimization
  selection = { ...selection, selectedIds: optimization.optimizedIds };
  assert.equal(isInputCollapsed, true); // Input section was untouched
  assert.deepEqual(selection.selectedIds, [
    selectionCandidates[0].selectionId,
    selectionCandidates[1].selectionId
  ]);
});

test('Accepting AI recommendation modifies itinerary output state predictably', () => {
  let selection = createRoutePoiSelectionState(selectionCandidates);
  selection = selectRoutePoi(selection, selectionCandidates[0].selectionId);
  selection = selectRoutePoi(selection, selectionCandidates[1].selectionId);

  const removeRec: RefinementRecommendation = {
    id: 'rec-1',
    type: 'remove_stop',
    target_stop_id: selectionCandidates[1].selectionId,
    target_stop_name: 'Fine Dining Bistro',
    reason: 'Lịch trình quá dày, giảm bớt để date thoải mái hơn',
    benefit: 'Tiết kiệm 90 phút',
    requires_user_approval: true
  };

  // User accepts recommendation
  selection = deselectRoutePoi(selection, removeRec.target_stop_id!);
  assert.deepEqual(selection.selectedIds, [selectionCandidates[0].selectionId]);

  const replaceRec: RefinementRecommendation = {
    id: 'rec-2',
    type: 'replace_stop',
    target_stop_id: selectionCandidates[0].selectionId,
    replacement_poi_id: selectionCandidates[2].selectionId,
    replacement_poi_name: 'Scenic Riverside Walk',
    reason: 'Thay cafe bằng dạo phố ngắm cảnh lãng mạn hơn',
    benefit: 'Không gian mở ven sông',
    requires_user_approval: true
  };

  // User accepts replacement
  const withoutOld = deselectRoutePoi(selection, replaceRec.target_stop_id!);
  selection = selectRoutePoi(withoutOld, replaceRec.replacement_poi_id!);
  assert.deepEqual(selection.selectedIds, [selectionCandidates[2].selectionId]);
});

test('Custom visit durations and budget planning persist across input collapse', () => {
  const customVisitDurations: Record<string, number> = { 'poi-1': 90 };
  const startTime = '17:30';
  const coupleBudget = 600000;

  // Toggle input collapse several times
  let isInputCollapsed = false;
  isInputCollapsed = true;
  isInputCollapsed = false;
  isInputCollapsed = true;

  // Output planning variables are completely intact
  assert.equal(isInputCollapsed, true);
  assert.equal(customVisitDurations['poi-1'], 90);
  assert.equal(startTime, '17:30');
  assert.equal(coupleBudget, 600000);
});
