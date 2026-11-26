import { ApiError, fetchWithAuth } from './apiClient.ts';

export const ITINERARY_REFINE_ENDPOINT = '/api/v1/itinerary/ai/refine';

export interface RefinementLocationPoint {
  name: string;
  latitude: number;
  longitude: number;
}

export interface RefinementStopItem {
  stop_id: string;
  name: string;
  category: string;
  latitude: number;
  longitude: number;
  visit_duration_minutes: number;
  estimated_cost_vnd?: number | null;
  price_status: string;
  opening_hours_raw?: string | null;
  opening_hours_status: string;
  order_index: number;
}

export interface RefinementCandidatePoi {
  poi_id: string;
  name: string;
  category: string;
  latitude: number;
  longitude: number;
  rating?: number | null;
  review_count?: number | null;
  price_min?: number | null;
  price_max?: number | null;
  route_proximity_meters?: number | null;
  route_progress?: number | null;
  opening_hours?: string | null;
  address?: string | null;
  district?: string | null;
}

export interface RefinementRouteSummary {
  total_travel_minutes: number;
  total_distance_meters: number;
}

export interface RefinementTimelineSummary {
  start_time: string;
  total_visit_minutes: number;
  total_duration_minutes: number;
  available_duration_minutes?: number | null;
  time_constraint_status: string;
}

export interface RefinementBudgetSummary {
  total_estimated_cost_vnd: number;
  configured_budget_vnd?: number | null;
  budget_status: string;
}

export interface RefinementTripContext {
  plan_date?: string | null;
  transportation_mode?: string | null;
  preferences?: string[];
  notes?: string | null;
}

export interface ItineraryRefineRequest {
  user_query: string;
  origin: RefinementLocationPoint;
  destination: RefinementLocationPoint;
  current_stops: RefinementStopItem[];
  candidate_pois: RefinementCandidatePoi[];
  route_summary?: RefinementRouteSummary;
  timeline_summary?: RefinementTimelineSummary;
  budget_summary?: RefinementBudgetSummary;
  trip_context?: RefinementTripContext;
}

/** Normalize frontend numeric values to the integer contract used by the backend. */
export function normalizeItineraryRefineRequest(
  request: ItineraryRefineRequest
): ItineraryRefineRequest {
  if (!request.route_summary) return request;

  return {
    ...request,
    route_summary: {
      ...request.route_summary,
      total_distance_meters: Math.round(request.route_summary.total_distance_meters)
    }
  };
}

export interface RefinementIntentAnalysis {
  action_type?: string | null;
  vibe: string[];
  pace: string;
  max_budget_vnd?: number | null;
  max_duration_minutes?: number | null;
  requested_categories: string[];
  special_preferences: string[];
  excluded_foods?: string[];
  excluded_categories?: string[];
  excluded_vibes?: string[];
}

export interface RefinementAssessment {
  summary: string;
  pace: 'relaxed' | 'balanced' | 'busy' | string;
  time_feasibility: 'feasible' | 'tight' | 'infeasible' | 'unknown' | string;
  budget_feasibility: 'within_budget' | 'over_budget' | 'unknown' | string;
  issues: string[];
}

export type RefinementActionType =
  | 'add_stop'
  | 'remove_stop'
  | 'replace_stop'
  | 'adjust_duration'
  | 'reorder_stops'
  | 'general_advice';

export interface RefinementRecommendation {
  id: string;
  type: RefinementActionType;
  target_stop_id?: string | null;
  target_stop_name?: string | null;
  replacement_poi_id?: string | null;
  replacement_poi_name?: string | null;
  replacement_poi?: RefinementCandidatePoi | null;
  proposed_duration_minutes?: number | null;
  reason: string;
  benefit: string;
  trade_off?: string | null;
  requires_user_approval: boolean;
}

export interface ItineraryRefineResponse {
  status: 'success' | 'unavailable' | 'error';
  message?: string | null;
  provider: string;
  intent_analysis: RefinementIntentAnalysis;
  itinerary_assessment: RefinementAssessment;
  recommendations: RefinementRecommendation[];
  candidate_pois?: RefinementCandidatePoi[];
}

export class ItineraryRefineApiError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(message: string, status: number, code: string) {
    super(message);
    this.name = 'ItineraryRefineApiError';
    this.status = status;
    this.code = code;
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function isValidItineraryRefineResponse(value: unknown): value is ItineraryRefineResponse {
  if (!isRecord(value)) return false;
  if (value.status !== 'success' && value.status !== 'unavailable' && value.status !== 'error') {
    return false;
  }
  if (typeof value.provider !== 'string') return false;
  if (!isRecord(value.intent_analysis) || !isRecord(value.itinerary_assessment)) return false;
  if (!Array.isArray(value.recommendations)) return false;

  for (const rec of value.recommendations) {
    if (!isRecord(rec)) return false;
    if (typeof rec.id !== 'string' || typeof rec.type !== 'string') return false;
    if (typeof rec.reason !== 'string' || typeof rec.benefit !== 'string') return false;
  }

  return true;
}

export function parseItineraryRefineResponse(value: unknown): ItineraryRefineResponse {
  if (!isValidItineraryRefineResponse(value)) {
    throw new ItineraryRefineApiError(
      'Itinerary Refine API returned a malformed or invalid response.',
      502,
      'INVALID_RESPONSE'
    );
  }
  return value;
}

function mapApiError(error: ApiError): ItineraryRefineApiError {
  if (error.status === 422) {
    return new ItineraryRefineApiError(
      'The backend rejected the itinerary refinement request (422).',
      error.status,
      'REQUEST_REJECTED'
    );
  }
  if (error.status === 503) {
    return new ItineraryRefineApiError(
      'AI itinerary refinement is currently unavailable (503).',
      error.status,
      'SERVICE_UNAVAILABLE'
    );
  }
  if (error.status === 504) {
    return new ItineraryRefineApiError(
      'AI itinerary refinement timed out (504).',
      error.status,
      'REQUEST_TIMEOUT'
    );
  }
  if (error.status === 404) {
    return new ItineraryRefineApiError(
      error.message || 'AI itinerary refinement proxy is disabled or unavailable on the backend (404).',
      error.status,
      'PROXY_UNAVAILABLE'
    );
  }
  if (error.status === 0) {
    return new ItineraryRefineApiError(
      'Network failure or request aborted while refining itinerary.',
      0,
      'NETWORK_ERROR'
    );
  }
  return new ItineraryRefineApiError(
    error.message || 'AI itinerary refinement failed.',
    error.status,
    'UNKNOWN_ERROR'
  );
}

export async function refineItineraryWithAi(
  request: ItineraryRefineRequest,
  signal?: AbortSignal
): Promise<ItineraryRefineResponse> {
  if (!request.user_query || !request.user_query.trim()) {
    throw new ItineraryRefineApiError(
      'Query string cannot be empty.',
      400,
      'EMPTY_QUERY'
    );
  }

  try {
    const rawData = await fetchWithAuth(ITINERARY_REFINE_ENDPOINT, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json'
      },
      body: JSON.stringify(normalizeItineraryRefineRequest(request)),
      signal
    });

    return parseItineraryRefineResponse(rawData);
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') {
      throw error;
    }
    if (error instanceof ApiError) {
      throw mapApiError(error);
    }
    if (error instanceof ItineraryRefineApiError) {
      throw error;
    }
    throw new ItineraryRefineApiError(
      'An unexpected error occurred while refining the itinerary.',
      500,
      'UNEXPECTED_ERROR'
    );
  }
}
