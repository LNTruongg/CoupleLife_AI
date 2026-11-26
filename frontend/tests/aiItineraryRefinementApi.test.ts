import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  ITINERARY_REFINE_ENDPOINT,
  ItineraryRefineApiError,
  isValidItineraryRefineResponse,
  normalizeItineraryRefineRequest,
  parseItineraryRefineResponse,
  refineItineraryWithAi,
  type ItineraryRefineRequest,
  type ItineraryRefineResponse
} from '../src/services/aiItineraryRefinementApi.ts';

const validRequest = (): ItineraryRefineRequest => ({
  user_query: 'Tui muốn đi date nhẹ nhàng khoảng 3 tiếng, thích cafe với ngắm cảnh',
  origin: { name: 'Bến Bạch Đằng', latitude: 10.7719, longitude: 106.7067 },
  destination: { name: 'Hồ Con Rùa', latitude: 10.7828, longitude: 106.6958 },
  current_stops: [
    {
      stop_id: 'stop-1',
      name: 'Quán ăn A',
      category: 'Quán ăn',
      latitude: 10.775,
      longitude: 106.702,
      visit_duration_minutes: 60,
      estimated_cost_vnd: 400000,
      price_status: 'exact',
      opening_hours_status: 'verified_open',
      order_index: 0
    }
  ],
  candidate_pois: [
    {
      poi_id: 'cand-1',
      name: 'Cafe View Sông',
      category: 'Café/Dessert',
      latitude: 10.776,
      longitude: 106.704,
      rating: 4.8,
      price_min: 40000,
      price_max: 90000
    }
  ]
});

const validResponse = (): ItineraryRefineResponse => ({
  status: 'success',
  message: 'Analysed by Groq',
  provider: 'groq (openai/gpt-oss-20b)',
  intent_analysis: {
    vibe: ['nhẹ nhàng', 'lãng mạn'],
    pace: 'relaxed',
    max_budget_vnd: null,
    max_duration_minutes: 180,
    requested_categories: ['cafe', 'ngắm cảnh'],
    special_preferences: ['gần lộ trình']
  },
  itinerary_assessment: {
    summary: 'Lịch trình hiện có 1 điểm dừng, phù hợp với thời gian 3 tiếng.',
    pace: 'relaxed',
    time_feasibility: 'feasible',
    budget_feasibility: 'within_budget',
    issues: []
  },
  recommendations: [
    {
      id: 'rec-1',
      type: 'replace_stop',
      target_stop_id: 'stop-1',
      target_stop_name: 'Quán ăn A',
      replacement_poi_id: 'cand-1',
      replacement_poi_name: 'Cafe View Sông',
      reason: 'Đúng sở thích cafe ngắm cảnh của bạn',
      benefit: 'Trải nghiệm lãng mạn hơn',
      requires_user_approval: true
    }
  ]
});

function replaceFetch(implementation: typeof fetch): () => void {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = implementation;
  return () => {
    globalThis.fetch = originalFetch;
  };
}

test('rejects empty query before calling fetch', async () => {
  const req = validRequest();
  req.user_query = '   ';

  await assert.rejects(
    async () => refineItineraryWithAi(req),
    (err: unknown) => {
      assert(err instanceof ItineraryRefineApiError);
      assert.equal(err.code, 'EMPTY_QUERY');
      return true;
    }
  );
});

test('posts valid payload and parses successful response', async () => {
  let capturedUrl = '';
  let capturedBody = '';

  const restoreFetch = replaceFetch(async (input, init) => {
    capturedUrl = String(input);
    capturedBody = String(init?.body);
    return new Response(JSON.stringify(validResponse()), {
      status: 200,
      headers: { 'Content-Type': 'application/json' }
    });
  });

  try {
    const res = await refineItineraryWithAi(validRequest());
    assert.equal(capturedUrl, ITINERARY_REFINE_ENDPOINT);
    assert.match(capturedBody, /nhẹ nhàng/);
    assert.equal(res.status, 'success');
    assert.equal(res.provider, 'groq (openai/gpt-oss-20b)');
    assert.equal(res.recommendations.length, 1);
    assert.equal(res.recommendations[0].type, 'replace_stop');
    assert.equal(res.recommendations[0].requires_user_approval, true);
  } finally {
    restoreFetch();
  }
});

test('normalizes fractional route distance with Math.round at the request boundary', () => {
  const request = validRequest();
  request.route_summary = {
    total_travel_minutes: 18,
    total_distance_meters: 1234.6
  };

  assert.equal(
    normalizeItineraryRefineRequest(request).route_summary?.total_distance_meters,
    1235
  );
});

test('preserves integer and zero route distances', () => {
  const integerRequest = validRequest();
  integerRequest.route_summary = {
    total_travel_minutes: 18,
    total_distance_meters: 1234
  };
  assert.equal(
    normalizeItineraryRefineRequest(integerRequest).route_summary?.total_distance_meters,
    1234
  );

  const zeroRequest = validRequest();
  zeroRequest.route_summary = {
    total_travel_minutes: 0,
    total_distance_meters: 0
  };
  assert.equal(
    normalizeItineraryRefineRequest(zeroRequest).route_summary?.total_distance_meters,
    0
  );
});

test('sends the normalized integer route distance to the backend', async () => {
  let capturedBody = '';
  const restoreFetch = replaceFetch(async (_input, init) => {
    capturedBody = String(init?.body);
    return new Response(JSON.stringify(validResponse()), {
      status: 200,
      headers: { 'Content-Type': 'application/json' }
    });
  });

  try {
    const request = validRequest();
    request.route_summary = {
      total_travel_minutes: 18,
      total_distance_meters: 987.5
    };
    await refineItineraryWithAi(request);
    const body = JSON.parse(capturedBody) as ItineraryRefineRequest;
    assert.equal(body.route_summary?.total_distance_meters, 988);
    assert.equal(Number.isInteger(body.route_summary?.total_distance_meters), true);
  } finally {
    restoreFetch();
  }
});

test('validates response and rejects malformed payload', () => {
  assert.equal(isValidItineraryRefineResponse(null), false);
  assert.equal(isValidItineraryRefineResponse({ status: 'invalid' }), false);
  assert.equal(isValidItineraryRefineResponse({ status: 'success' }), false); // missing provider, intent etc.
  assert.equal(isValidItineraryRefineResponse(validResponse()), true);

  assert.throws(
    () => parseItineraryRefineResponse({ status: 'bad' }),
    /malformed or invalid response/
  );
});

test('maps backend HTTP 422 to REQUEST_REJECTED error', async () => {
  const restoreFetch = replaceFetch(async () => {
    return new Response(JSON.stringify({ detail: 'Unprocessable Entity' }), {
      status: 422,
      headers: { 'Content-Type': 'application/json' }
    });
  });

  try {
    await assert.rejects(
      async () => refineItineraryWithAi(validRequest()),
      (err: unknown) => {
        assert(err instanceof ItineraryRefineApiError);
        assert.equal(err.status, 422);
        assert.equal(err.code, 'REQUEST_REJECTED');
        return true;
      }
    );
  } finally {
    restoreFetch();
  }
});

test('maps backend HTTP 503 to SERVICE_UNAVAILABLE error', async () => {
  const restoreFetch = replaceFetch(async () => {
    return new Response(JSON.stringify({ detail: 'Service Unavailable' }), {
      status: 503,
      headers: { 'Content-Type': 'application/json' }
    });
  });

  try {
    await assert.rejects(
      async () => refineItineraryWithAi(validRequest()),
      (err: unknown) => {
        assert(err instanceof ItineraryRefineApiError);
        assert.equal(err.status, 503);
        assert.equal(err.code, 'SERVICE_UNAVAILABLE');
        return true;
      }
    );
  } finally {
    restoreFetch();
  }
});

test('maps backend HTTP 504 to REQUEST_TIMEOUT error', async () => {
  const restoreFetch = replaceFetch(async () => {
    return new Response(JSON.stringify({ detail: 'Gateway Timeout' }), {
      status: 504,
      headers: { 'Content-Type': 'application/json' }
    });
  });

  try {
    await assert.rejects(
      async () => refineItineraryWithAi(validRequest()),
      (err: unknown) => {
        assert(err instanceof ItineraryRefineApiError);
        assert.equal(err.status, 504);
        assert.equal(err.code, 'REQUEST_TIMEOUT');
        return true;
      }
    );
  } finally {
    restoreFetch();
  }
});

test('maps backend HTTP 404 proxy unavailable to PROXY_UNAVAILABLE error with detail', async () => {
  const restoreFetch = replaceFetch(async () => {
    return new Response(JSON.stringify({ detail: 'AI-Itinerary-Refine proxy is unavailable.' }), {
      status: 404,
      headers: { 'Content-Type': 'application/json' }
    });
  });

  try {
    await assert.rejects(
      async () => refineItineraryWithAi(validRequest()),
      (err: unknown) => {
        assert(err instanceof ItineraryRefineApiError);
        assert.equal(err.status, 404);
        assert.equal(err.code, 'PROXY_UNAVAILABLE');
        assert.match(err.message, /AI-Itinerary-Refine proxy is unavailable/);
        return true;
      }
    );
  } finally {
    restoreFetch();
  }
});

test('propagates AbortSignal cancellation cleanly', async () => {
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
    const request = refineItineraryWithAi(validRequest(), controller.signal);
    controller.abort();
    await assert.rejects(request);
    assert.equal(capturedSignal, controller.signal);
  } finally {
    restoreFetch();
  }
});

