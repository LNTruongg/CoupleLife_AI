import assert from 'node:assert/strict';
import { test } from 'node:test';
import { HCM_LOCATIONS, searchLocations } from '../src/data/hcmLocations.ts';
import {
  createSelectedTripLocation,
  createTripLocationFromPlace,
  createTripLocationFromInput,
  getLocationAccuracyInfo,
  getResolvedTripLocations,
  isValidLocationCoordinates,
  isValidLocationItem,
  swapTripLocationSelections
} from '../src/components/itinerary/locationResolution.ts';

const findLocation = (id: string) => {
  const location = HCM_LOCATIONS.find((item) => item.id === id);
  assert.ok(location, `Expected location ${id} in the local dataset`);
  return location;
};

test('selecting a specific location retains the complete candidate and valid coordinates', () => {
  const candidate = findLocation('landmark-diamond-plaza');
  const selection = createSelectedTripLocation(candidate);

  assert.equal(selection.status, 'selected');
  assert.equal(selection.selectedLocation, candidate);
  assert.equal(isValidLocationCoordinates(candidate), true);
});

test('typed text remains unresolved and editing replaces a previous selection', () => {
  const selected = createSelectedTripLocation(findLocation('landmark-diamond-plaza'));
  const typed = createTripLocationFromInput('123 Example Street, District 1');

  assert.equal(selected.status, 'selected');
  assert.equal(typed.status, 'unresolved');
  assert.equal(typed.selectedLocation, null);
});

test('district and street coordinates are disclosed as representative rather than exact', () => {
  const district = findLocation('district-q1');
  const street = findLocation('street-nguyen-hue');

  assert.equal(getLocationAccuracyInfo(district.accuracy).approximate, true);
  assert.equal(getLocationAccuracyInfo(street.accuracy).approximate, true);
  assert.equal(street.accuracy, 'representative_point');
});

test('broad searches keep multiple candidates selectable with their accuracy metadata', () => {
  const candidates = searchLocations('Quận 1', 16);
  const district = candidates.find((candidate) => candidate.id === 'district-q1');

  assert.ok(candidates.length > 1);
  assert.ok(district);
  assert.equal(district.accuracy, 'centroid');
  assert.equal(isValidLocationItem(district), true);
});

test('missing, non-finite, and out-of-range coordinates cannot resolve a location', () => {
  const candidate = findLocation('landmark-diamond-plaza');
  const { latitude: _latitude, ...missingLatitude } = candidate;

  assert.equal(isValidLocationCoordinates(missingLatitude), false);
  assert.equal(isValidLocationCoordinates({ latitude: Number.NaN, longitude: 106.7 }), false);
  assert.equal(isValidLocationCoordinates({ latitude: 10.7, longitude: 181 }), false);
  assert.equal(createSelectedTripLocation(missingLatitude).status, 'unresolved');
});

test('a matching place without coordinates remains unresolved instead of becoming exact', () => {
  const selection = createTripLocationFromPlace({
    id: 'poi-without-coordinates',
    name: 'Unresolved Place',
    address: '1 Test Street',
    latitude: null,
    longitude: null
  });

  assert.equal(selection.status, 'unresolved');
  assert.equal(selection.selectedLocation, null);
});

test('swapping endpoints preserves both complete selection objects', () => {
  const origin = createSelectedTripLocation(findLocation('landmark-diamond-plaza'));
  const destination = createSelectedTripLocation(findLocation('landmark-dinh-doc-lap'));
  const [swappedOrigin, swappedDestination] = swapTripLocationSelections(origin, destination);

  assert.equal(swappedOrigin, destination);
  assert.equal(swappedDestination, origin);
});

test('routing is eligible only when both endpoint selections are valid', () => {
  const origin = createSelectedTripLocation(findLocation('landmark-diamond-plaza'));
  const destination = createSelectedTripLocation(findLocation('landmark-dinh-doc-lap'));
  const invalidDestination = createSelectedTripLocation({
    ...findLocation('landmark-dinh-doc-lap'),
    latitude: Number.NaN
  });

  assert.ok(getResolvedTripLocations(origin, destination));
  assert.equal(getResolvedTripLocations(origin, createTripLocationFromInput('Typed only')), null);
  assert.equal(getResolvedTripLocations(origin, createTripLocationFromInput('')), null);
  assert.equal(getResolvedTripLocations(createTripLocationFromInput(''), createTripLocationFromInput('')), null);
  assert.equal(getResolvedTripLocations(origin, invalidDestination), null);
});
