import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  createRoutePoiDisplayItems,
  createRoutePoiMapItems,
  createSelectedRoutePoiMarkerKeys,
  getRoutePoiEndpointLabel,
  getRoutePoiMarkerLatLng,
  formatRoutePoiDistance,
  formatRoutePoiPrice,
  formatRoutePoiProgress,
  getRoutePolylineLatLngs,
  getRoutePoiReasonLabels,
  getRoutePoiScoreSignals
} from '../src/components/itinerary/routePoiPresentation.ts';
import type { RoutePoiCandidate } from '../src/services/routePoiTypes.ts';
import type { RoutingResult } from '../src/services/routingTypes.ts';

function candidate(overrides: Partial<RoutePoiCandidate> = {}): RoutePoiCandidate {
  return {
    latitude: 10.77,
    longitude: 106.7,
    distance_to_route_meters: 125,
    nearest_route_coordinate: [106.7, 10.77],
    nearest_segment_index: 0,
    ...overrides
  };
}

test('preserves backend candidate order and returned rank', () => {
  const items = createRoutePoiDisplayItems([
    candidate({ poi_id: 'first', name: 'First', rank: 1 }),
    candidate({ poi_id: 'second', name: 'Second', rank: 2 })
  ]);

  assert.deepEqual(items.map((item) => item.candidate.name), ['First', 'Second']);
  assert.deepEqual(items.map((item) => item.rank), [1, 2]);
});

test('keeps React card keys unique while identical POI rows share one selection identity', () => {
  const place = candidate({ poi_id: 'same', name: 'Same place' });
  const items = createRoutePoiDisplayItems([place, { ...place }]);

  assert.notEqual(items[0]?.key, items[1]?.key);
  assert.equal(items[0]?.selectionId, items[1]?.selectionId);
  assert.equal(items[0]?.markerKey, items[1]?.markerKey);
});

test('omits invalid map coordinates and deduplicates markers without changing list order', () => {
  const route: RoutingResult = {
    origin: { latitude: 10.7, longitude: 106.6 },
    destination: { latitude: 10.8, longitude: 106.8 },
    geometry: {
      type: 'LineString',
      coordinates: [[106.6, 10.7], [106.8, 10.8]]
    },
    distance_meters: 1000,
    duration_seconds: 900,
    provider: { name: 'OSRM', profile: 'driving' }
  };
  const items = createRoutePoiDisplayItems([
    candidate({ poi_id: 'same', name: 'First' }),
    candidate({ poi_id: 'same', name: 'Duplicate' }),
    candidate({ poi_id: 'bad', latitude: 91, name: 'Invalid' }),
    candidate({ poi_id: 'last', name: 'Last' })
  ]);

  assert.deepEqual(items.map((item) => item.candidate.name), ['First', 'Duplicate', 'Invalid', 'Last']);
  assert.notEqual(items[0].key, items[1].key);
  assert.notEqual(items[0].selectionId, items[1].selectionId);
  assert.equal(items[0].markerKey, items[1].markerKey);
  assert.deepEqual(
    createRoutePoiMapItems(items).map((item) => item.candidate.name),
    ['First', 'Last']
  );
});

test('highlights every current itinerary POI marker simultaneously', () => {
  const items = createRoutePoiMapItems(createRoutePoiDisplayItems([
    candidate({ poi_id: 'one', name: 'One' }),
    candidate({ poi_id: 'two', name: 'Two', longitude: 106.71 }),
    candidate({ poi_id: 'three', name: 'Three', longitude: 106.72 })
  ]));
  const selectedIds = new Set([items[0]!.selectionId!, items[1]!.selectionId!]);
  const selectedMarkers = createSelectedRoutePoiMarkerKeys(items, selectedIds);

  assert.equal(selectedMarkers.size, 2);
  assert.equal(selectedMarkers.has(items[0]!.markerKey), true);
  assert.equal(selectedMarkers.has(items[1]!.markerKey), true);
  assert.equal(selectedMarkers.has(items[2]!.markerKey), false);
});

test('identifies POIs at route endpoints so they can reuse the existing endpoint markers', () => {
  const route: RoutingResult = {
    origin: { latitude: 10.7, longitude: 106.6 },
    destination: { latitude: 10.8, longitude: 106.8 },
    geometry: {
      type: 'LineString',
      coordinates: [[106.6, 10.7], [106.8, 10.8]]
    },
    distance_meters: 1000,
    duration_seconds: 900,
    provider: { name: 'OSRM', profile: 'driving' }
  };
  const items = createRoutePoiDisplayItems([
    candidate({ poi_id: 'start', latitude: 10.7, longitude: 106.6 }),
    candidate({ poi_id: 'middle', latitude: 10.75, longitude: 106.72 }),
    candidate({ poi_id: 'end', latitude: 10.8, longitude: 106.8 })
  ]);

  assert.deepEqual(
    items.map((item) => getRoutePoiEndpointLabel(item.candidate, route)),
    ['A', null, 'B']
  );
});

test('uses original venue coordinates for POI markers', () => {
  assert.deepEqual(
    getRoutePoiMarkerLatLng(candidate({ latitude: 10.75, longitude: 106.72 })),
    [10.75, 106.72]
  );
  assert.equal(getRoutePoiMarkerLatLng(candidate({ latitude: 91 })), null);
});

test('renders optional recommendation metadata only when it is valid and known', () => {
  const place = candidate({
    community_stars: 4.5,
    review_count: 12,
    price_min: 100000,
    price_max: 200000,
    reason_tags: ['near_route', 'unknown_reason', 'toString', '__proto__'],
    score_breakdown: {
      route_proximity: 0.8,
      preference_relevance: null,
      unknown_score: 0.9
    }
  });

  assert.equal(formatRoutePoiPrice(place), '100.000–200.000 đ/người');
  assert.deepEqual(getRoutePoiReasonLabels(place), ['Close to the route']);
  assert.deepEqual(getRoutePoiScoreSignals(place), [
    { key: 'route_proximity', label: 'Route proximity', value: 0.8 },
    { key: 'preference_relevance', label: 'Preference match', value: null }
  ]);
  assert.equal(formatRoutePoiPrice(candidate()), null);
});

test('formats route-relative distance and progress safely', () => {
  assert.equal(formatRoutePoiDistance(125), '125 m from route');
  assert.equal(formatRoutePoiDistance(Number.POSITIVE_INFINITY), null);
  assert.equal(formatRoutePoiProgress(0.35), '35% along the route');
  assert.equal(formatRoutePoiProgress(1.1), null);
});

test('converts actual GeoJSON route coordinates from longitude-latitude to Leaflet latitude-longitude', () => {
  const route: RoutingResult = {
    origin: { latitude: 10.7, longitude: 106.6 },
    destination: { latitude: 10.8, longitude: 106.8 },
    geometry: {
      type: 'LineString',
      coordinates: [
        [106.6, 10.7],
        [106.72, 10.75],
        [106.8, 10.8]
      ]
    },
    distance_meters: 1000,
    duration_seconds: 900,
    provider: { name: 'OSRM', profile: 'driving' }
  };

  assert.deepEqual(getRoutePolylineLatLngs(route), [
    [10.7, 106.6],
    [10.75, 106.72],
    [10.8, 106.8]
  ]);
  assert.equal(getRoutePolylineLatLngs({
    ...route,
    geometry: { type: 'LineString', coordinates: [[106.6, 10.7], [181, 10.8]] }
  }), null);
});
