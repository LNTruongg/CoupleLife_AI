import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  canApplyGooglePlaceResolution,
  googlePlacePoiFingerprint,
  selectUnresolvedGooglePlacePois,
  type CachedGooglePlaceResolution
} from '../src/services/googlePlacesIdentityApi.ts';

test('stale request A cannot apply after request B becomes current', () => {
  const requestA = new AbortController();
  const requestB = new AbortController();

  assert.equal(canApplyGooglePlaceResolution('A', 'B', requestA.signal), false);
  assert.equal(canApplyGooglePlaceResolution('B', 'B', requestB.signal), true);
});

test('aborted requests cannot update resolution state', () => {
  const request = new AbortController();
  request.abort();

  assert.equal(canApplyGooglePlaceResolution('A', 'A', request.signal), false);
});

test('a current request can apply when it is not aborted', () => {
  const request = new AbortController();
  assert.equal(canApplyGooglePlaceResolution('A', 'A', request.signal), true);
});

test('unchanged successful POIs are reused while new POIs remain pending', () => {
  const unchanged = {
    poi_id: 'poi-1', name: 'Cafe', latitude: 10.7, longitude: 106.7
  };
  const added = {
    poi_id: 'poi-2', name: 'Park', latitude: 10.8, longitude: 106.8
  };
  const cache = new Map<string, CachedGooglePlaceResolution>([
    ['poi-1', {
      fingerprint: googlePlacePoiFingerprint(unchanged),
      result: { poi_id: 'poi-1', status: 'matched', google_place_id: 'google-1' }
    }]
  ]);

  assert.deepEqual(selectUnresolvedGooglePlacePois([unchanged, added], cache), [added]);
});

test('unavailable cached results are retried', () => {
  const poi = { poi_id: 'poi-1', name: 'Cafe', latitude: 10.7, longitude: 106.7 };
  const cache = new Map<string, CachedGooglePlaceResolution>([
    ['poi-1', {
      fingerprint: googlePlacePoiFingerprint(poi),
      result: { poi_id: 'poi-1', status: 'unavailable' }
    }]
  ]);

  assert.deepEqual(selectUnresolvedGooglePlacePois([poi], cache), [poi]);
});
