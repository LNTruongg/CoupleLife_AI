import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildGoogleMapsRouteUrl } from '../src/services/googleMapsUrl.ts';

const place = (name: string, latitude: number | null, longitude: number | null) => ({
  name,
  district: 'Quận 1',
  latitude,
  longitude
});

test('builds a single-place URL with latitude before longitude', () => {
  const url = buildGoogleMapsRouteUrl([place('Anchor', 10.1234567, 106.7654321)]);

  assert.match(url, /maps\/search\/\?api=1/);
  assert.match(decodeURIComponent(url), /query=10\.123457,106\.765432/);
});

test('includes every intermediate waypoint in itinerary order', () => {
  const url = buildGoogleMapsRouteUrl([
    place('Origin', 10.1, 106.1),
    place('Stop One', 10.2, 106.2),
    place('Stop Two', 10.3, 106.3),
    place('Destination', 10.4, 106.4)
  ]);
  const decoded = decodeURIComponent(url);

  assert.match(decoded, /origin=10\.100000,106\.100000/);
  assert.match(decoded, /destination=10\.400000,106\.400000/);
  assert.match(decoded, /waypoints=10\.200000,106\.200000\|10\.300000,106\.300000/);
});

test('uses an encoded identity search for unresolved places without fabricating coordinates', () => {
  const url = buildGoogleMapsRouteUrl([place('Coffee & Books', null, null)]);

  assert.match(decodeURIComponent(url), /Coffee & Books, Quận 1, TP\. Hồ Chí Minh/);
  assert.doesNotMatch(url, /10\.7769|106\.7009/);
});

test('uses a verified Google Place ID with the existing search fallback query', () => {
  const url = buildGoogleMapsRouteUrl([{
    name: 'Coffee & Books',
    district: 'Quận 1',
    latitude: 10.7769,
    longitude: 106.7009,
    googlePlaceId: 'ChIJverified place'
  }]);

  assert.match(url, /query_place_id=ChIJverified%20place/);
  assert.match(decodeURIComponent(url), /query=10\.776900,106\.700900/);
});

test('preserves route order while adding verified destination and waypoint IDs', () => {
  const url = buildGoogleMapsRouteUrl([
    { name: 'Origin', latitude: 10.1, longitude: 106.1 },
    { name: 'Stop', latitude: 10.2, longitude: 106.2, googlePlaceId: 'place-stop' },
    { name: 'Destination', latitude: 10.3, longitude: 106.3, googlePlaceId: 'place-destination' }
  ]);
  const decoded = decodeURIComponent(url);
  assert.match(decoded, /origin=10\.100000,106\.100000/);
  assert.match(decoded, /destination=10\.300000,106\.300000/);
  assert.match(decoded, /destination_place_id=place-destination/);
  assert.match(decoded, /waypoints=10\.200000,106\.200000/);
  assert.match(decoded, /waypoint_place_ids=place-stop/);
});
