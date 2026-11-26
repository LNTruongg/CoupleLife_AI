import type { GeoJSONLineString } from './routingTypes.ts';

export interface RoutePoiDiscoveryRequest {
  geometry: GeoJSONLineString;
  corridor_radius_meters?: number;
  categories?: string[] | null;
  preferred_categories?: string[] | null;
  preference_query?: string | null;
  limit?: number;
}

export interface RoutePoiCandidate {
  poi_id?: string | null;
  source_provider?: string | null;
  osm_id?: number | null;
  osm_type?: 'node' | 'way' | 'relation' | null;
  name?: string | null;
  category?: string | null;
  address?: string | null;
  district?: string | null;
  latitude: number;
  longitude: number;
  price_min?: number | null;
  price_max?: number | null;
  price_mid?: number | null;
  community_stars?: number | null;
  review_count?: number | null;
  couple_score?: number | null;
  opening_hours?: string | null;
  distance_to_route_meters: number;
  nearest_route_coordinate: [number, number];
  nearest_segment_index: number;
  rank?: number | null;
  ranking_score?: number | null;
  score_breakdown?: Record<string, number | null>;
  effective_weights?: Record<string, number>;
  quality_source?: 'bayesian_rating' | 'couple_score' | 'neutral_prior' | null;
  route_progress?: number | null;
  reason_tags?: string[];
}

export interface RoutePoiRankingMetadata {
  method?: 'weighted_route_suitability_v1';
  personalization_available?: boolean;
  preference_signals?: string[];
  weights?: Record<string, number>;
  distance_measure?: 'straight_line_to_route';
  skipped_invalid_candidate_count?: number;
}

export interface RoutePoiDiscoveryResponse {
  candidates: RoutePoiCandidate[];
  candidate_count: number;
  corridor_radius_meters: number;
  ranking?: RoutePoiRankingMetadata | null;
}
