import assert from 'node:assert/strict';
import { test } from 'node:test';
import { clearAccessToken, setAccessToken } from '../src/services/apiClient.ts';
import {
  discoverRoutePois,
  isValidRoutePoiDiscoveryRequest,
  isValidRoutePoiDiscoveryResponse,
  parseRoutePoiDiscoveryResponse,
  RoutePoiApiError
} from '../src/services/routePoiApi.ts';
import type {
  RoutePoiCandidate,
  RoutePoiDiscoveryRequest,
  RoutePoiDiscoveryResponse
} from '../src/services/routePoiTypes.ts';

const validRequest = (): RoutePoiDiscoveryRequest => ({
  geometry: {
    type: 'LineString',
    coordinates: [
      [106.7, 10.7],
      [106.8, 10.8]
    ]
  }
});

const validCandidate = (): RoutePoiCandidate => ({
  latitude: 10.71,
  longitude: 106.71,
  distance_to_route_meters: 125,
  nearest_route_coordinate: [106.7, 10.7],
  nearest_segment_index: 0
});

const validResponse = (): RoutePoiDiscoveryResponse => ({
  candidates: [validCandidate()],
  candidate_count: 1,
  corridor_radius_meters: 500,
  ranking: {
    method: 'weighted_route_suitability_v1',
    personalization_available: true,
    preference_signals: ['Romantic'],
    weights: { couple_score: 0.5 },
    distance_measure: 'straight_line_to_route',
    skipped_invalid_candidate_count: 0
  }
});

function replaceFetch(implementation: typeof fetch): () => void {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = implementation;
  return () => {
    globalThis.fetch = originalFetch;
  };
}

test('posts the actual route contract to the authenticated same-origin backend endpoint', async () => {
  let endpoint = '';
  let requestInit: RequestInit | undefined;
  const responseBody = validResponse();
  const request = {
    ...validRequest(),
    corridor_radius_meters: 750,
    categories: ['cafe', 'restaurant'],
    preferred_categories: ['cafe'],
    preference_query: 'Romantic. A quiet cafe.',
    limit: 50,
    unsupported_field: 'must not be forwarded'
  };
  const restoreFetch = replaceFetch(async (input, init) => {
    endpoint = input.toString();
    requestInit = init;
    return new Response(JSON.stringify(responseBody), { status: 200 });
  });
  setAccessToken('frontend-user-token');

  try {
    const result = await discoverRoutePois(request);
    assert.equal(endpoint, '/api/v1/route-pois');
    assert.equal(requestInit?.method, 'POST');
    assert.equal(requestInit?.credentials, 'include');
    assert.equal(new Headers(requestInit?.headers).get('Authorization'), 'Bearer frontend-user-token');
    assert.equal(new Headers(requestInit?.headers).get('Content-Type'), 'application/json');
    assert.deepEqual(result, responseBody);

    const body = JSON.parse(String(requestInit?.body)) as Record<string, unknown>;
    assert.deepEqual(body.geometry, request.geometry);
    assert.equal(body.corridor_radius_meters, 750);
    assert.deepEqual(body.categories, ['cafe', 'restaurant']);
    assert.deepEqual(body.preferred_categories, ['cafe']);
    assert.equal(body.preference_query, 'Romantic. A quiet cafe.');
    assert.equal(body.limit, 50);
    assert.equal('unsupported_field' in body, false);
    assert.equal(JSON.stringify(body).includes('frontend-user-token'), false);
    assert.equal(JSON.stringify(result).includes('internal-token'), false);
  } finally {
    restoreFetch();
    clearAccessToken();
  }
});

test('validates request coordinates and optional ranking parameters', async () => {
  assert.equal(isValidRoutePoiDiscoveryRequest(validRequest()), true);
  assert.equal(isValidRoutePoiDiscoveryRequest({
    geometry: { type: 'LineString', coordinates: [[106.7, 10.7]] }
  }), false);
  assert.equal(isValidRoutePoiDiscoveryRequest({
    geometry: { type: 'LineString', coordinates: [[181, 10.7], [106.8, 10.8]] }
  }), false);
  assert.equal(isValidRoutePoiDiscoveryRequest({
    geometry: { type: 'LineString', coordinates: [[106.7, 91], [106.8, 10.8]] }
  }), false);
  assert.equal(isValidRoutePoiDiscoveryRequest({
    geometry: { type: 'LineString', coordinates: [[106.7, 10.7], [106.8, 10.8]] },
    corridor_radius_meters: Number.POSITIVE_INFINITY
  }), false);
  assert.equal(isValidRoutePoiDiscoveryRequest({
    geometry: { type: 'LineString', coordinates: [[106.7, 10.7], [106.8, 10.8]] },
    preference_query: 'x'.repeat(301)
  }), false);
  assert.equal(isValidRoutePoiDiscoveryRequest({
    geometry: { type: 'LineString', coordinates: [[106.7, 10.7], [106.8, 10.8]] },
    preference_query: '😀'.repeat(300)
  }), true);
  await assert.rejects(
    discoverRoutePois({ ...validRequest(), preference_query: 'x'.repeat(301) }),
    RoutePoiApiError
  );
});

test('accepts empty results, missing optional candidate fields, and additive unknown fields', () => {
  const response = {
    candidates: [],
    candidate_count: 0,
    corridor_radius_meters: 500,
    future_compatible_field: { added: true }
  };
  assert.equal(isValidRoutePoiDiscoveryResponse(response), true);
  assert.deepEqual(parseRoutePoiDiscoveryResponse(response), response);
});

test('rejects malformed candidate coordinates, counts, and non-finite score values', () => {
  const base = validResponse();
  assert.equal(isValidRoutePoiDiscoveryResponse({ ...base, candidates: {} }), false);
  assert.equal(isValidRoutePoiDiscoveryResponse({ ...base, candidate_count: 2 }), false);
  assert.equal(isValidRoutePoiDiscoveryResponse({
    ...base,
    candidates: [{ ...validCandidate(), latitude: 91 }],
    candidate_count: 1
  }), false);
  const { nearest_segment_index: _nearestSegmentIndex, ...missingSegmentIndex } = validCandidate();
  assert.equal(isValidRoutePoiDiscoveryResponse({
    ...base,
    candidates: [missingSegmentIndex],
    candidate_count: 1
  }), false);
  assert.equal(isValidRoutePoiDiscoveryResponse({
    ...base,
    candidates: [{ ...validCandidate(), nearest_route_coordinate: [181, 10.7] }],
    candidate_count: 1
  }), false);
  assert.equal(isValidRoutePoiDiscoveryResponse({
    ...base,
    candidates: [{ ...validCandidate(), ranking_score: Number.NaN }],
    candidate_count: 1
  }), false);
  assert.equal(isValidRoutePoiDiscoveryResponse({
    ...base,
    candidates: [{ ...validCandidate(), score_breakdown: { quality: Number.POSITIVE_INFINITY } }],
    candidate_count: 1
  }), false);
  assert.equal(isValidRoutePoiDiscoveryResponse({
    ...base,
    candidates: [{ ...validCandidate(), effective_weights: { distance: -0.1 } }],
    candidate_count: 1
  }), false);
  assert.throws(() => parseRoutePoiDiscoveryResponse({ candidates: 'invalid' }), RoutePoiApiError);
});

test('maps backend validation, unavailable, and timeout responses to safe API errors', async () => {
  for (const [status, code] of [
    [422, 'REQUEST_REJECTED'],
    [503, 'SERVICE_UNAVAILABLE'],
    [504, 'REQUEST_TIMEOUT']
  ] as const) {
    const restoreFetch = replaceFetch(async () =>
      new Response(JSON.stringify({ message: 'do-not-disclose-internal-token' }), { status })
    );
    try {
      await assert.rejects(
        discoverRoutePois(validRequest()),
        (error: unknown) =>
          error instanceof RoutePoiApiError &&
          error.status === status &&
          error.code === code &&
          !error.message.includes('do-not-disclose-internal-token')
      );
    } finally {
      restoreFetch();
    }
  }
});

test('reports malformed JSON and network failures without leaking response details', async () => {
  const restoreMalformedFetch = replaceFetch(async () => new Response('not-json', { status: 200 }));
  try {
    await assert.rejects(
      discoverRoutePois(validRequest()),
      (error: unknown) =>
        error instanceof RoutePoiApiError &&
        error.code === 'INVALID_RESPONSE' &&
        !error.message.includes('not-json')
    );
  } finally {
    restoreMalformedFetch();
  }

  const restoreNetworkFetch = replaceFetch(async () => {
    throw new TypeError('network failure');
  });
  try {
    await assert.rejects(
      discoverRoutePois(validRequest()),
      (error: unknown) =>
        error instanceof RoutePoiApiError &&
        error.status === 0 &&
        error.code === 'NETWORK_DISCONNECTED'
    );
  } finally {
    restoreNetworkFetch();
  }
});

test('passes cancellation to fetch and rejects an aborted request', async () => {
  let capturedSignal: AbortSignal | null = null;
  const restoreFetch = replaceFetch((_input, init) => new Promise<Response>((_resolve, reject) => {
    const signal = init?.signal;
    if (!signal) {
      reject(new Error('Expected an AbortSignal'));
      return;
    }
    capturedSignal = signal;
    signal.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')), {
      once: true
    });
  }));
  const controller = new AbortController();

  try {
    const request = discoverRoutePois(validRequest(), controller.signal);
    controller.abort();
    await assert.rejects(request);
    assert.equal(capturedSignal, controller.signal);
  } finally {
    restoreFetch();
  }
});
