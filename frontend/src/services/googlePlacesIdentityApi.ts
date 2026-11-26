import { ApiError, fetchWithAuth } from './apiClient.ts';

export interface SelectedGooglePlacePoi {
  poi_id: string;
  name: string;
  latitude: number;
  longitude: number;
  category?: string | null;
  address?: string | null;
}

export interface GooglePlaceResolutionResult {
  poi_id: string;
  status: 'matched' | 'ambiguous' | 'not_found' | 'unavailable';
  google_place_id?: string | null;
  confidence?: number | null;
  method?: string | null;
  reason?: string | null;
}

export interface CachedGooglePlaceResolution {
  fingerprint: string;
  result: GooglePlaceResolutionResult;
}

interface GooglePlaceResolutionResponse {
  results: GooglePlaceResolutionResult[];
}

const ENDPOINT = '/api/v1/google-places/resolve-selected';

export function canApplyGooglePlaceResolution(
  requestKey: string,
  currentRequestKey: string | null,
  signal: AbortSignal
): boolean {
  return !signal.aborted && requestKey === currentRequestKey;
}

export function googlePlacePoiFingerprint(poi: SelectedGooglePlacePoi): string {
  return JSON.stringify(poi);
}

export function selectUnresolvedGooglePlacePois(
  pois: SelectedGooglePlacePoi[],
  cache: ReadonlyMap<string, CachedGooglePlaceResolution>
): SelectedGooglePlacePoi[] {
  return pois.filter((poi) => {
    const cached = cache.get(poi.poi_id);
    return !cached
      || cached.fingerprint !== googlePlacePoiFingerprint(poi)
      || cached.result.status === 'unavailable';
  });
}

export async function resolveSelectedGooglePlaces(
  pois: SelectedGooglePlacePoi[],
  signal?: AbortSignal
): Promise<GooglePlaceResolutionResult[]> {
  if (pois.length === 0) return [];
  try {
    const response = await fetchWithAuth<unknown>(ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ pois }),
      signal
    });
    if (
      typeof response !== 'object' || response === null ||
      !Array.isArray((response as GooglePlaceResolutionResponse).results)
    ) {
      throw new ApiError('Google Places returned an invalid response.', 502, 'INVALID_RESPONSE');
    }
    return (response as GooglePlaceResolutionResponse).results.filter((result) =>
      result && typeof result.poi_id === 'string' &&
      ['matched', 'ambiguous', 'not_found', 'unavailable'].includes(result.status)
    );
  } catch (error) {
    if (error instanceof ApiError) throw error;
    throw new ApiError('Google Places resolution is unavailable.', 0, 'NETWORK_ERROR');
  }
}
