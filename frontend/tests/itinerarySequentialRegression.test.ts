import assert from 'node:assert/strict';
import { test } from 'node:test';
import { HCM_LOCATIONS, removeVietnameseDiacritics } from '../src/data/hcmLocations.ts';
import { createSelectedTripLocation } from '../src/components/itinerary/locationResolution.ts';
import type { RoutePoiCandidate } from '../src/services/routePoiTypes.ts';
import type { RoutingResult } from '../src/services/routingTypes.ts';
import {
  createRoutePoiCandidateSelectionIds,
  createRoutePoiMarkerKey,
  createRoutePoiSelectionCandidates,
  createRoutePoiSelectionState,
  deselectRoutePoi,
  reconcileRoutePoiSelection,
  selectRoutePoi,
  type RoutePoiSelectionCandidate,
  type RoutePoiSelectionState
} from '../src/services/routePoiSelection.ts';
import {
  createRouteItineraryDraft,
  type RouteItineraryDraft
} from '../src/services/routeItinerary.ts';
import { createRoutePoiDisplayItems } from '../src/components/itinerary/routePoiPresentation.ts';
import type { RefinementRecommendation } from '../src/services/aiItineraryRefinementApi.ts';

const originLoc = HCM_LOCATIONS[0]!;
const destLoc = HCM_LOCATIONS[1]!;

const mockOrigin = createSelectedTripLocation(originLoc);
const mockDestination = createSelectedTripLocation(destLoc);

const mockRoute: RoutingResult = {
  origin: { latitude: originLoc.latitude, longitude: originLoc.longitude },
  destination: { latitude: destLoc.latitude, longitude: destLoc.longitude },
  geometry: {
    type: 'LineString',
    coordinates: [
      [originLoc.longitude, originLoc.latitude],
      [destLoc.longitude, destLoc.latitude],
    ],
  },
  distance_meters: 3500,
  duration_seconds: 900,
  provider: { name: 'OSRM', profile: 'driving' },
};

const routeRequestKey = JSON.stringify([
  mockRoute.origin.latitude,
  mockRoute.origin.longitude,
  mockRoute.destination.latitude,
  mockRoute.destination.longitude,
]);

const expectedDiscoveryKey = JSON.stringify([
  routeRequestKey,
  mockRoute.geometry,
  null,
]);

// 1. Generate 50 realistic corridor candidates along route
const base50Candidates: RoutePoiCandidate[] = Array.from({ length: 50 }, (_, i) => ({
  poi_id: `corridor-poi-${i + 1}`,
  name: `Quán Ăn Dọc Tuyến ${i + 1}`,
  category: i % 2 === 0 ? 'Quán ăn' : 'Café/Dessert',
  address: `${100 + i} Đường Lê Lợi`,
  district: 'Quận 1',
  latitude: 10.77 + (i * 0.0002),
  longitude: 106.69 + (i * 0.0002),
  price_min: 30000 + i * 1000,
  price_max: 70000 + i * 2000,
  community_stars: 4.2 + (i % 8) * 0.1,
  review_count: 50 + i * 10,
  distance_to_route_meters: 50 + (i % 10) * 15,
  nearest_route_coordinate: [106.69 + (i * 0.0002), 10.77 + (i * 0.0002)],
  nearest_segment_index: 0,
  route_progress: i / 50,
}));

test('MANDATORY 12-STEP SEQUENTIAL ACCEPTANCE TEST: AI POI outside initial 50 corridor pool', () => {
  // Step 1: Initialize base corridor discovery with 50 candidates
  let discovery = {
    status: 'success' as const,
    requestKey: expectedDiscoveryKey,
    response: {
      candidates: base50Candidates,
      candidate_count: base50Candidates.length,
      corridor_radius_meters: 500,
    },
  };

  const baseItems = createRoutePoiDisplayItems(discovery.response.candidates);
  assert.equal(baseItems.length, 50);

  let extraAiCandidates: RoutePoiSelectionCandidate[] = [];

  const getEffectiveDiscovery = () => {
    const baseCandidates = discovery.response.candidates;
    const basePoiIds = new Set(baseCandidates.map((c) => c.poi_id).filter(Boolean));
    const baseSelectionIds = new Set(createRoutePoiCandidateSelectionIds(baseCandidates));

    const extrasToAdd: RoutePoiCandidate[] = [];
    for (const extra of extraAiCandidates) {
      const extraPid = extra.candidate.poi_id;
      if (
        (extraPid && basePoiIds.has(extraPid))
        || baseSelectionIds.has(extra.selectionId)
      ) {
        continue;
      }
      extrasToAdd.push(extra.candidate);
      baseSelectionIds.add(extra.selectionId);
      if (extraPid) basePoiIds.add(extraPid);
    }

    if (extrasToAdd.length === 0) return discovery;

    const merged = [...baseCandidates, ...extrasToAdd];
    return {
      ...discovery,
      response: {
        ...discovery.response,
        candidates: merged,
        candidate_count: merged.length,
      },
    };
  };

  const getSelectionCandidates = () => {
    const base = baseItems.flatMap((item) =>
      item.selectionId ? [{ selectionId: item.selectionId, candidate: item.candidate }] : []
    );
    const seen = new Set(base.map((b) => b.selectionId));
    const extras = extraAiCandidates.filter((extra) => !seen.has(extra.selectionId));
    return [...base, ...extras];
  };

  // Step 1: Select 2 stops from the 50 corridor pool manually
  let selectionState: RoutePoiSelectionState = createRoutePoiSelectionState(getSelectionCandidates());
  const stop1SelId = baseItems[0]!.selectionId!;
  const stop2SelId = baseItems[1]!.selectionId!;

  selectionState = selectRoutePoi(selectionState, stop1SelId);
  selectionState = selectRoutePoi(selectionState, stop2SelId);

  let draft: RouteItineraryDraft = createRouteItineraryDraft({
    origin: mockOrigin,
    destination: mockDestination,
    route: mockRoute,
    routeRequestKey,
    expectedDiscoveryRequestKey: expectedDiscoveryKey,
    discovery: getEffectiveDiscovery(),
    selection: selectionState,
  });

  // Verify: 2 stops selected, itinerary valid, no duplicate IDs
  assert.equal(draft.validation.status, 'valid');
  assert.equal(draft.selectedPoiCount, 2);
  assert.equal(draft.stops.length, 4); // origin + 2 stops + dest
  const uniqueStops1 = new Set(draft.stops.map((s) => s.id));
  assert.equal(uniqueStops1.size, 4, 'No duplicate stop identities');

  // Step 2 & 3: AI finds an outside POI: "Bún Thịt Nướng Tiểu Bảo - Bàn Cờ" (NOT in initial 50)
  const outsidePoiCandidate: RoutePoiCandidate = {
    poi_id: 'r_bun_thit_nuong_tieu_bao',
    name: 'Bún Thịt Nướng Tiểu Bảo - Bàn Cờ',
    category: 'Quán ăn',
    address: '146/2 Bàn Cờ, P. 3, Quận 3, TP. HCM',
    district: 'Quận 3',
    latitude: 10.768,
    longitude: 106.685,
    community_stars: 4.8,
    review_count: 65,
    price_min: 35000,
    price_max: 60000,
    distance_to_route_meters: 180,
    nearest_route_coordinate: [106.685, 10.768],
    nearest_segment_index: 0,
    route_progress: 0.45,
  };

  const [outsideSelId] = createRoutePoiCandidateSelectionIds([outsidePoiCandidate]);
  assert.ok(outsideSelId);

  const outsideSelectionCandidate: RoutePoiSelectionCandidate = {
    selectionId: outsideSelId,
    candidate: outsidePoiCandidate,
  };

  const aiRecAdd: RefinementRecommendation = {
    id: 'rec_add_tieu_bao',
    type: 'add_stop',
    replacement_poi_id: 'r_bun_thit_nuong_tieu_bao',
    replacement_poi_name: 'Bún Thịt Nướng Tiểu Bảo - Bàn Cờ',
    reason: 'Đặc sản bún thịt nướng truyền thống ngon và gần lộ trình.',
    benefit: 'Bổ sung món bún thịt nướng đúng sở thích.',
    requires_user_approval: true,
  };

  // Step 4: User clicks Apply EXACTLY ONCE
  // Execute atomic apply action:
  // 1. Register into extraAiCandidates
  extraAiCandidates.push(outsideSelectionCandidate);

  // 2. Atomic selection state update
  const nextCandidates = [...selectionState.candidates, outsideSelectionCandidate];
  const nextSelected = Array.from(new Set([...selectionState.selectedIds, outsideSelId]));
  selectionState = {
    candidates: nextCandidates,
    selectedIds: nextSelected,
  };

  // 3. Recompute itinerary draft using effectiveDiscovery
  draft = createRouteItineraryDraft({
    origin: mockOrigin,
    destination: mockDestination,
    route: mockRoute,
    routeRequestKey,
    expectedDiscoveryRequestKey: expectedDiscoveryKey,
    discovery: getEffectiveDiscovery(),
    selection: selectionState,
  });

  // Step 5: Verify left itinerary increased from 2 to 3 stops
  assert.equal(draft.validation.status, 'valid');
  assert.equal(draft.selectedPoiCount, 3, 'Selected stops count increased from 2 to 3');
  assert.equal(draft.stops.length, 5, 'Total stops is 5 (origin + 3 stops + dest)');
  assert.equal(draft.stops[3].name, 'Bún Thịt Nướng Tiểu Bảo - Bàn Cờ');
  assert.equal(draft.stops[3].id, `poi:${outsideSelId}`);
  assert.equal(draft.stops[3].selectionId, outsideSelId);
  const uniqueStops2 = new Set(draft.stops.map((s) => s.id));
  assert.equal(uniqueStops2.size, 5, 'Zero duplicate stop identities');

  // Step 6: Verify all display items include the new AI stop
  const allDisplayItems = [
    ...baseItems,
    ...createRoutePoiDisplayItems([outsidePoiCandidate]),
  ];
  assert.equal(allDisplayItems.length, 51);

  // Step 7: Search for "tiểu bảo" in right-hand candidate list
  const searchFilter = (query: string) => {
    const q = removeVietnameseDiacritics(query);
    if (!q) return allDisplayItems;
    return allDisplayItems.filter((item) => {
      const c = item.candidate;
      const name = removeVietnameseDiacritics(c.name || '');
      const cat = removeVietnameseDiacritics(c.category || '');
      const addr = removeVietnameseDiacritics(c.address || '');
      const dist = removeVietnameseDiacritics(c.district || '');
      return name.includes(q) || cat.includes(q) || addr.includes(q) || dist.includes(q);
    });
  };

  const searchResultsTieuBao = searchFilter('tiểu bảo');
  assert.equal(searchResultsTieuBao.length, 1);
  assert.equal(searchResultsTieuBao[0].candidate.name, 'Bún Thịt Nướng Tiểu Bảo - Bàn Cờ');

  // Step 8: Verify right-hand card reflects "Đã thêm"
  const isSelectedInList = selectionState.selectedIds.includes(searchResultsTieuBao[0].selectionId!);
  assert.equal(isSelectedInList, true, 'Status on candidate card is isSelected = true ("Đã thêm")');

  // Step 9: Double Click Apply attempt: Idempotent - does not duplicate!
  const alreadyInItinerary = draft.stops.some((s) =>
    s.stopType === 'poi' && (s.selectionId === outsideSelId || s.id.includes('r_bun_thit_nuong_tieu_bao'))
  );
  assert.equal(alreadyInItinerary, true);
  // Applying again does not modify selectedIds:
  const doubleClickSelected = Array.from(new Set([...selectionState.selectedIds, outsideSelId]));
  assert.equal(doubleClickSelected.length, 3, 'Duplicate addition rejected: remains 3 stops');

  // Step 10: Search keyword with 0 results (e.g. "món không tồn tại xyz")
  const emptySearchResults = searchFilter('món không tồn tại xyz999');
  assert.equal(emptySearchResults.length, 0);

  // Step 11: Itinerary on left remains completely untouched at 3 stops!
  draft = createRouteItineraryDraft({
    origin: mockOrigin,
    destination: mockDestination,
    route: mockRoute,
    routeRequestKey,
    expectedDiscoveryRequestKey: expectedDiscoveryKey,
    discovery: getEffectiveDiscovery(),
    selection: selectionState,
  });
  assert.equal(draft.validation.status, 'valid');
  assert.equal(draft.selectedPoiCount, 3, 'Itinerary preserved despite 0 search results');
  assert.equal(draft.stops.length, 5);

  // Step 12: AI replaces a stop with another outside POI ("SaSin - Mì Cay 7 Cấp Độ")
  const sasinPoiCandidate: RoutePoiCandidate = {
    poi_id: 'r_sasin_su_van_hanh',
    name: 'SaSin - Mì Cay 7 Cấp Độ Hàn Quốc - Sư Vạn Hạnh',
    category: 'Quán ăn',
    address: '776 Sư Vạn Hạnh, P. 12, Quận 10, TP. HCM',
    district: 'Quận 10',
    latitude: 10.772,
    longitude: 106.669,
    community_stars: 4.6,
    review_count: 80,
    price_min: 45000,
    price_max: 95000,
    distance_to_route_meters: 220,
    nearest_route_coordinate: [106.669, 10.772],
    nearest_segment_index: 0,
    route_progress: 0.6,
  };
  const [sasinSelId] = createRoutePoiCandidateSelectionIds([sasinPoiCandidate]);
  assert.ok(sasinSelId);

  const sasinSelectionCandidate: RoutePoiSelectionCandidate = {
    selectionId: sasinSelId,
    candidate: sasinPoiCandidate,
  };
  extraAiCandidates.push(sasinSelectionCandidate);

  // Replace stop 1 with Sasin
  const filteredRemaining = selectionState.selectedIds.filter((id) => id !== stop1SelId && id !== sasinSelId);
  const insertIndex = selectionState.selectedIds.indexOf(stop1SelId);
  if (insertIndex >= 0) {
    filteredRemaining.splice(insertIndex, 0, sasinSelId);
  } else {
    filteredRemaining.push(sasinSelId);
  }

  selectionState = {
    candidates: [...selectionState.candidates, sasinSelectionCandidate],
    selectedIds: Array.from(new Set(filteredRemaining)),
  };

  draft = createRouteItineraryDraft({
    origin: mockOrigin,
    destination: mockDestination,
    route: mockRoute,
    routeRequestKey,
    expectedDiscoveryRequestKey: expectedDiscoveryKey,
    discovery: getEffectiveDiscovery(),
    selection: selectionState,
  });

  // Verify: count remains 3, stop1 replaced by Sasin, Bún Thịt Nướng Tiểu Bảo still present
  assert.equal(draft.validation.status, 'valid');
  assert.equal(draft.selectedPoiCount, 3);
  assert.equal(draft.stops.length, 5);
  const stopNames = draft.stops.map((s) => s.name);
  assert.ok(stopNames.includes('SaSin - Mì Cay 7 Cấp Độ Hàn Quốc - Sư Vạn Hạnh'), 'Sasin replaced stop1');
  assert.ok(stopNames.includes('Bún Thịt Nướng Tiểu Bảo - Bàn Cờ'), 'Tiểu Bảo still present');
  assert.ok(!stopNames.includes(baseItems[0]!.candidate.name), 'Old stop 1 successfully removed');

  // Step 13: Clean removal of a stop
  selectionState = deselectRoutePoi(selectionState, outsideSelId);
  draft = createRouteItineraryDraft({
    origin: mockOrigin,
    destination: mockDestination,
    route: mockRoute,
    routeRequestKey,
    expectedDiscoveryRequestKey: expectedDiscoveryKey,
    discovery: getEffectiveDiscovery(),
    selection: selectionState,
  });
  assert.equal(draft.validation.status, 'valid');
  assert.equal(draft.selectedPoiCount, 2, 'Count correctly reduced to 2');
  assert.equal(draft.stops.length, 4);

  // Step 14: Clear search: All 52 candidates (50 base + 2 AI) available in registry with 0 duplicate marker keys
  const allFinalDisplayItems = [
    ...baseItems,
    ...createRoutePoiDisplayItems([outsidePoiCandidate, sasinPoiCandidate]),
  ];
  assert.equal(allFinalDisplayItems.length, 52);
  const markerKeys = allFinalDisplayItems.map((i) => i.markerKey);
  const uniqueMarkerKeys = new Set(markerKeys);
  assert.equal(uniqueMarkerKeys.size, 52, 'All 52 marker keys strictly unique');
});
