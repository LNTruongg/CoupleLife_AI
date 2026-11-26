import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  calculateCandidateCostVnd,
  checkOpeningHoursStatus,
  formatDurationHoursMinutes,
  generateRouteItineraryPlan,
  getDefaultVisitDurationMinutes,
  isValidTimeString,
  minutesToTimeString,
  parseOpeningHours,
  timeStringToMinutes
} from '../src/services/routeItineraryPlanning.ts';
import type { RoutePoiCandidate } from '../src/services/routePoiTypes.ts';
import type { RouteItineraryDraft } from '../src/services/routeItinerary.ts';
import type { MultiWaypointRoutingState } from '../src/services/multiWaypointRoutingLifecycle.ts';
import type { RoutingResult } from '../src/services/routingTypes.ts';

const mockBaseRoute: RoutingResult = {
  origin: { latitude: 10.77, longitude: 106.70 },
  destination: { latitude: 10.82, longitude: 106.74 },
  geometry: {
    type: 'LineString',
    coordinates: [[106.70, 10.77], [106.74, 10.82]]
  },
  distance_meters: 6000,
  duration_seconds: 1200, // 20 minutes
  provider: { name: 'OSRM', profile: 'driving' }
};

const cafeCandidate: RoutePoiCandidate = {
  poi_id: 'poi-cafe',
  name: 'Romantic Coffee',
  category: 'Cafe',
  latitude: 10.78,
  longitude: 106.71,
  price_min: 40000,
  price_max: 60000,
  opening_hours: '07:00 - 22:00',
  distance_to_route_meters: 20,
  nearest_route_coordinate: [106.71, 10.78],
  nearest_segment_index: 0,
  route_progress: 0.3
};

const restaurantCandidate: RoutePoiCandidate = {
  poi_id: 'poi-rest',
  name: 'Fine Dining Saigon',
  category: 'Nhà hàng ẩm thực',
  latitude: 10.80,
  longitude: 106.72,
  price_mid: 250000,
  opening_hours: '11:00-14:00|17:30-22:00',
  distance_to_route_meters: 40,
  nearest_route_coordinate: [106.72, 10.80],
  nearest_segment_index: 0,
  route_progress: 0.7
};

const freeParkCandidate: RoutePoiCandidate = {
  poi_id: 'poi-park',
  name: 'Central Park Walkway',
  category: 'Công viên',
  latitude: 10.81,
  longitude: 106.73,
  // No price
  opening_hours: null,
  distance_to_route_meters: 30,
  nearest_route_coordinate: [106.73, 10.81],
  nearest_segment_index: 0,
  route_progress: 0.85
};

function createMockDraft(candidates: RoutePoiCandidate[]): RouteItineraryDraft {
  const poiStops = candidates.map((c, index) => ({
    id: `poi:${c.poi_id}`,
    stopType: 'poi' as const,
    coordinate: { latitude: c.latitude, longitude: c.longitude },
    name: c.name!,
    category: c.category ?? null,
    address: null,
    sourcePoiId: c.poi_id ?? null,
    selectionId: c.poi_id!,
    selectionOrder: index + 1,
    itineraryOrder: index + 2
  }));

  return {
    kind: 'route-itinerary-draft',
    id: 'draft-test-1',
    stops: [
      { id: 'origin', stopType: 'origin', coordinate: mockBaseRoute.origin, name: 'Origin A', itineraryOrder: 1 },
      ...poiStops,
      { id: 'destination', stopType: 'destination', coordinate: mockBaseRoute.destination, name: 'Destination B', itineraryOrder: poiStops.length + 2 }
    ],
    selectedPoiCount: candidates.length,
    validation: { status: 'valid', issues: [] }
  };
}

test('time utilities: converts between HH:MM and minutes', () => {
  assert.equal(timeStringToMinutes('18:30'), 18 * 60 + 30);
  assert.equal(minutesToTimeString(1110), '18:30');
  assert.equal(minutesToTimeString(24 * 60 + 15), '00:15');
  assert.equal(formatDurationHoursMinutes(45), '45 phút');
  assert.equal(formatDurationHoursMinutes(135), '2h 15m');
  assert.equal(formatDurationHoursMinutes(120), '2 giờ');
});

test('selected ranked POI produces an over-budget warning at the itinerary boundary', () => {
  const rankedCandidate = {
    ...restaurantCandidate,
    rank: 1,
    price_mid: 400000
  };
  const draft = createMockDraft([rankedCandidate]);
  const plan = generateRouteItineraryPlan({
    draft,
    candidatesById: new Map([[rankedCandidate.poi_id!, rankedCandidate]]),
    multiWaypointState: { status: 'idle' },
    fallbackRoute: mockBaseRoute,
    startTime: '18:00',
    availableDurationHours: 3,
    configuredBudgetVnd: 500000,
    partySize: 2
  });

  assert.equal(plan.stops[1]?.selectionId, rankedCandidate.poi_id);
  assert.equal(plan.stops[1]?.estimatedCostVnd, 800000);
  assert.equal(plan.summary.budgetStatus, 'exceeded');
  assert.ok(plan.summary.warnings.length > 0);
});

test('selected POI opening-hours outcomes distinguish closed from unverified', () => {
  const closedCandidate = {
    ...cafeCandidate,
    poi_id: 'poi-closed',
    rank: 1,
    opening_hours: '08:00 - 09:00'
  };
  const unknownCandidate = {
    ...cafeCandidate,
    poi_id: 'poi-unknown-hours',
    rank: 2,
    opening_hours: 'hours vary by season'
  };
  const draft = createMockDraft([closedCandidate, unknownCandidate]);
  const plan = generateRouteItineraryPlan({
    draft,
    candidatesById: new Map([
      [closedCandidate.poi_id!, closedCandidate],
      [unknownCandidate.poi_id!, unknownCandidate]
    ]),
    multiWaypointState: { status: 'idle' },
    fallbackRoute: mockBaseRoute,
    startTime: '18:00',
    availableDurationHours: 4,
    configuredBudgetVnd: 1_000_000
  });

  assert.equal(plan.stops[1]?.openingHoursStatus, 'verified_closed');
  assert.ok(plan.stops[1]?.openingHoursWarning);
  assert.equal(plan.stops[2]?.openingHoursStatus, 'unverified');
  assert.ok(plan.stops[2]?.openingHoursWarning);
  assert.equal(
    plan.stops.filter((stop) => stop.openingHoursStatus === 'verified_closed').length,
    1
  );
});

test('invalid planning time is surfaced instead of silently producing a trusted schedule', () => {
  assert.equal(isValidTimeString('18:30'), true);
  assert.equal(isValidTimeString('25:90'), false);
  const draft = createMockDraft([]);
  const plan = generateRouteItineraryPlan({
    draft,
    candidatesById: new Map(),
    multiWaypointState: { status: 'idle' },
    fallbackRoute: mockBaseRoute,
    startTime: '25:90',
    availableDurationHours: 3,
    configuredBudgetVnd: 500000
  });
  assert.ok(plan.summary.warnings.some((warning) => warning.includes('không hợp lệ')));
});

test('category default visit durations match sensible tourism/dating benchmarks', () => {
  assert.equal(getDefaultVisitDurationMinutes('Cafe'), 45);
  assert.equal(getDefaultVisitDurationMinutes('Quán cà phê hẹn hò'), 45);
  assert.equal(getDefaultVisitDurationMinutes('Nhà hàng lãng mạn'), 75);
  assert.equal(getDefaultVisitDurationMinutes('Bảo tàng mỹ thuật'), 90);
  assert.equal(getDefaultVisitDurationMinutes('Công viên bờ sông'), 45);
  assert.equal(getDefaultVisitDurationMinutes('Trung tâm mua sắm'), 60);
  assert.equal(getDefaultVisitDurationMinutes('Rạp chiếu phim CGV'), 90);
  assert.equal(getDefaultVisitDurationMinutes(null), 45);
});

test('opening hours parsing and status verification', () => {
  // Normal daytime shift
  const shifts1 = parseOpeningHours('08:00 - 22:00');
  assert.equal(shifts1.length, 1);
  assert.equal(shifts1[0]?.openMinutes, 480);
  assert.equal(shifts1[0]?.closeMinutes, 1320);

  // Arriving at 18:00 for 45 min visit -> open
  const check1 = checkOpeningHoursStatus('08:00 - 22:00', 18 * 60, 45);
  assert.equal(check1.status, 'verified_open');
  assert.equal(check1.warning, null);

  // Arriving at 23:00 for 45 min visit -> closed
  const check2 = checkOpeningHoursStatus('08:00 - 22:00', 23 * 60, 45);
  assert.equal(check2.status, 'verified_closed');
  assert.ok(check2.warning?.includes('Đóng cửa') || check2.warning?.includes('đóng cửa'));

  // Missing opening hours -> unverified
  const check3 = checkOpeningHoursStatus(null, 18 * 60, 45);
  assert.equal(check3.status, 'unverified');
  assert.ok(check3.warning?.includes('Chưa có thông tin'));
});

test('opening-hours conflicts include before-opening and visit-over-closing cases', () => {
  assert.equal(checkOpeningHoursStatus('10:00 - 22:00', 9 * 60 + 30, 45).status, 'verified_closed');
  assert.equal(checkOpeningHoursStatus('10:00 - 22:00', 21 * 60 + 30, 60).status, 'verified_closed');
  assert.equal(checkOpeningHoursStatus('17:00 - 01:00', 23 * 60, 90).status, 'verified_open');
});

test('budget calculation: distinguishes exact, range, and unknown costs without fabricating data', () => {
  // Exact mid price for party of 2
  const calc1 = calculateCandidateCostVnd(restaurantCandidate, 2);
  assert.equal(calc1.status, 'known_exact');
  assert.equal(calc1.estimatedCostVnd, 500000); // 250k * 2

  // Range price for party of 2: avg(40k, 60k) * 2 = 100k
  const calc2 = calculateCandidateCostVnd(cafeCandidate, 2);
  assert.equal(calc2.status, 'known_range');
  assert.equal(calc2.estimatedCostVnd, 100000);

  // Free / unknown price: never silently zeroed!
  const calc3 = calculateCandidateCostVnd(freeParkCandidate, 2);
  assert.equal(calc3.status, 'unknown');
  assert.equal(calc3.estimatedCostVnd, null);
});

test('generates chronological itinerary plan with accurate arrival, visit, and departure times', () => {
  const draft = createMockDraft([cafeCandidate, restaurantCandidate]);
  const candidatesById = new Map<string, RoutePoiCandidate>([
    ['poi-cafe', cafeCandidate],
    ['poi-rest', restaurantCandidate]
  ]);

  // Multiwaypoint route with 3 legs: Leg 0 (A->Cafe: 10m), Leg 1 (Cafe->Rest: 15m), Leg 2 (Rest->B: 12m)
  const mockMultiRoute: MultiWaypointRoutingState = {
    status: 'success',
    requestId: 'req-1',
    draftId: draft.id,
    contextKey: 'ctx-1',
    result: {
      request_id: 'req-1',
      status: 'success',
      provider: { name: 'OSRM', profile: 'driving' },
      geometry: { type: 'LineString', coordinates: [[106.7, 10.77], [106.74, 10.82]] },
      distance_meters: 8000,
      duration_seconds: 2220,
      waypoints: [],
      legs: [
        { leg_index: 0, origin_waypoint_id: 'origin', destination_waypoint_id: 'poi:poi-cafe', distance_meters: 2500, duration_seconds: 600 }, // 10 min
        { leg_index: 1, origin_waypoint_id: 'poi:poi-cafe', destination_waypoint_id: 'poi:poi-rest', distance_meters: 3000, duration_seconds: 900 }, // 15 min
        { leg_index: 2, origin_waypoint_id: 'poi:poi-rest', destination_waypoint_id: 'destination', distance_meters: 2500, duration_seconds: 720 }  // 12 min
      ]
    }
  };

  const plan = generateRouteItineraryPlan({
    draft,
    candidatesById,
    multiWaypointState: mockMultiRoute,
    fallbackRoute: mockBaseRoute,
    startTime: '18:00',
    availableDurationHours: 4, // 240 mins
    configuredBudgetVnd: 1000000, // 1M VND
    partySize: 2
  });

  // Verify chronology:
  // Origin A: departs at 18:00
  assert.equal(plan.stops[0]?.departureTime, '18:00');

  // Cafe: travels 10m -> arrives at 18:10. Cafe default visit is 45m -> departs at 18:55
  assert.equal(plan.stops[1]?.arrivalTime, '18:10');
  assert.equal(plan.stops[1]?.visitDurationMinutes, 45);
  assert.equal(plan.stops[1]?.departureTime, '18:55');

  // Restaurant: travels 15m -> arrives at 19:10. Restaurant default visit is 75m -> departs at 20:25
  assert.equal(plan.stops[2]?.arrivalTime, '19:10');
  assert.equal(plan.stops[2]?.visitDurationMinutes, 75);
  assert.equal(plan.stops[2]?.departureTime, '20:25');

  // Destination B: travels 12m -> arrives at 20:37
  assert.equal(plan.stops[3]?.arrivalTime, '20:37');

  // Summary checks
  // Total travel: 10 + 15 + 12 = 37 min
  // Total visit: 45 + 75 = 120 min
  // Total duration: 157 min (2h 37m) <= 240 min -> within limit
  assert.equal(plan.summary.totalTravelMinutes, 37);
  assert.equal(plan.summary.totalVisitMinutes, 120);
  assert.equal(plan.summary.totalDurationMinutes, 157);
  assert.equal(plan.summary.timeConstraintStatus, 'within_limit');

  // Budget checks: Cafe (100k) + Restaurant (500k) = 600k <= 1000k -> within budget
  assert.equal(plan.summary.totalEstimatedCostVnd, 600000);
  assert.equal(plan.summary.budgetStatus, 'within_budget');
  assert.equal(plan.summary.budgetDifferenceVnd, 400000);
});

test('detects time constraint exceeded and budget exceeded correctly', () => {
  const draft = createMockDraft([cafeCandidate, restaurantCandidate]);
  const candidatesById = new Map<string, RoutePoiCandidate>([
    ['poi-cafe', cafeCandidate],
    ['poi-rest', restaurantCandidate]
  ]);

  const mockMultiRoute: MultiWaypointRoutingState = {
    status: 'success',
    requestId: 'req-1',
    draftId: draft.id,
    contextKey: 'ctx-1',
    result: {
      request_id: 'req-1',
      status: 'success',
      provider: { name: 'OSRM', profile: 'driving' },
      geometry: { type: 'LineString', coordinates: [[106.7, 10.77], [106.74, 10.82]] },
      distance_meters: 8000,
      duration_seconds: 2220,
      waypoints: [],
      legs: [
        { leg_index: 0, origin_waypoint_id: 'origin', destination_waypoint_id: 'poi:poi-cafe', distance_meters: 2500, duration_seconds: 600 }, // 10 min
        { leg_index: 1, origin_waypoint_id: 'poi:poi-cafe', destination_waypoint_id: 'poi:poi-rest', distance_meters: 3000, duration_seconds: 900 }, // 15 min
        { leg_index: 2, origin_waypoint_id: 'poi:poi-rest', destination_waypoint_id: 'destination', distance_meters: 2500, duration_seconds: 720 }  // 12 min
      ]
    }
  };

  // User only has 2 hours (120 min) and 500.000 đ budget
  const plan = generateRouteItineraryPlan({
    draft,
    candidatesById,
    multiWaypointState: mockMultiRoute,
    fallbackRoute: mockBaseRoute,
    startTime: '18:00',
    availableDurationHours: 2, // 120 mins (itinerary takes 157 mins)
    configuredBudgetVnd: 500000, // 500k (itinerary takes 600k)
    partySize: 2
  });

  assert.equal(plan.summary.timeConstraintStatus, 'exceeded');
  assert.equal(plan.summary.timeDifferenceMinutes, -37); // exceeded by 37 min
  assert.equal(plan.summary.budgetStatus, 'exceeded');
  assert.equal(plan.summary.budgetDifferenceVnd, -100000); // exceeded by 100k
  assert.ok(plan.summary.warnings.some((w) => w.includes('vượt thời gian cho phép')));
  assert.ok(plan.summary.warnings.some((w) => w.includes('vượt ngân sách')));
});

test('supports custom visit duration per stop over category defaults', () => {
  const draft = createMockDraft([cafeCandidate]);
  const candidatesById = new Map<string, RoutePoiCandidate>([['poi-cafe', cafeCandidate]]);

  // User sets custom visit duration of 90 min for Cafe instead of default 45 min
  const plan = generateRouteItineraryPlan({
    draft,
    candidatesById,
    multiWaypointState: { status: 'idle' },
    fallbackRoute: mockBaseRoute,
    startTime: '18:00',
    availableDurationHours: 3,
    configuredBudgetVnd: 500000,
    customVisitDurations: { 'poi-cafe': 90 }
  });

  assert.equal(plan.stops[1]?.visitDurationMinutes, 90);
  assert.equal(plan.stops[1]?.isVisitDurationCustom, true);
  assert.equal(plan.summary.totalVisitMinutes, 90);
});

test('marks unavailable multi-waypoint travel as approximate without changing stop order', () => {
  const draft = createMockDraft([cafeCandidate]);
  const plan = generateRouteItineraryPlan({
    draft,
    candidatesById: new Map([[cafeCandidate.poi_id!, cafeCandidate]]),
    multiWaypointState: {
      status: 'error',
      requestId: 'failed',
      draftId: draft.id,
      contextKey: 'ctx',
      message: 'failed'
    },
    fallbackRoute: mockBaseRoute,
    startTime: '18:00',
    availableDurationHours: 3,
    configuredBudgetVnd: 500000
  });

  assert.deepEqual(plan.stops.map((stop) => stop.stopType), ['origin', 'poi', 'destination']);
  assert.equal(plan.stops[1]?.travelDurationSource, 'approximate');
  assert.ok(plan.summary.warnings.length > 0);
});

test('invalid custom visit duration falls back safely and reports a warning', () => {
  const draft = createMockDraft([cafeCandidate]);
  const plan = generateRouteItineraryPlan({
    draft,
    candidatesById: new Map([[cafeCandidate.poi_id!, cafeCandidate]]),
    multiWaypointState: { status: 'idle' },
    fallbackRoute: mockBaseRoute,
    startTime: '18:00',
    availableDurationHours: 3,
    configuredBudgetVnd: 500000,
    customVisitDurations: { [cafeCandidate.poi_id!]: -10 }
  });

  assert.equal(plan.stops[1]?.visitDurationMinutes, 45);
  assert.equal(plan.stops[1]?.isVisitDurationCustom, false);
  assert.ok(plan.summary.warnings.length > 0);
});

test('reports unknown cost locations without converting missing price to zero', () => {
  const draft = createMockDraft([cafeCandidate, freeParkCandidate]);
  const candidatesById = new Map<string, RoutePoiCandidate>([
    ['poi-cafe', cafeCandidate],
    ['poi-park', freeParkCandidate]
  ]);

  const plan = generateRouteItineraryPlan({
    draft,
    candidatesById,
    multiWaypointState: { status: 'idle' },
    fallbackRoute: mockBaseRoute,
    startTime: '18:00',
    availableDurationHours: 3,
    configuredBudgetVnd: 500000
  });

  assert.equal(plan.summary.knownCostStopCount, 1);
  assert.equal(plan.summary.unknownCostStopCount, 1);
  // Free park is marked unknown, not 0!
  assert.equal(plan.stops[2]?.priceStatus, 'unknown');
  assert.equal(plan.stops[2]?.estimatedCostVnd, null);
  assert.ok(plan.summary.warnings.some((w) => w.includes('chưa có thông tin giá')));
});
