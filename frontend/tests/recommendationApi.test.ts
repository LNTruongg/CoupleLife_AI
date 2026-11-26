import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mapApiItemToRestaurant, type RecommendationApiItem } from '../src/services/recommendationApi.ts';

const item = (overrides: Partial<RecommendationApiItem> = {}): RecommendationApiItem => ({
  rank: 1,
  restaurant_id: 'poi-original-1',
  name: 'Original Place',
  district: 'Quận 1',
  address: '1 Test Street',
  latitude: 10.7771,
  longitude: 106.7012,
  price_min: 100000,
  price_max: 200000,
  community_stars: 4.5,
  review_count: 10,
  opening_hours: null,
  category: 'cafe',
  group_score: 0.9,
  food_score: 0.9,
  date_score: 0.9,
  tradeoff_label: null,
  explanation: 'test',
  highlight_aspects: [],
  ...overrides
});

test('preserves missing recommendation coordinates as null without fabricating a location', () => {
  const result = mapApiItemToRestaurant(item({ latitude: null, longitude: null }));

  assert.equal(result.id, 'poi-original-1');
  assert.equal(result.name, 'Original Place');
  assert.equal(result.address, '1 Test Street');
  assert.equal(result.latitude, null);
  assert.equal(result.longitude, null);
});

test('preserves valid recommendation coordinates and identity unchanged', () => {
  const result = mapApiItemToRestaurant(item({
    restaurant_id: 'poi-valid-7',
    latitude: 10.812345,
    longitude: 106.734567
  }));

  assert.equal(result.id, 'poi-valid-7');
  assert.equal(result.latitude, 10.812345);
  assert.equal(result.longitude, 106.734567);
});

test('marks out-of-range or non-finite coordinates unresolved', () => {
  const result = mapApiItemToRestaurant(item({ latitude: 91, longitude: Number.NaN }));

  assert.equal(result.latitude, null);
  assert.equal(result.longitude, null);
});
