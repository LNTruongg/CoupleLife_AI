import type {
  LocationAccuracy,
  LocationItem,
  LocationType
} from '../../data/hcmLocations';

export type TripLocationSelection =
  | { status: 'selected'; inputValue: string; selectedLocation: LocationItem }
  | { status: 'unresolved'; inputValue: string; selectedLocation: null }
  | { status: 'empty'; inputValue: string; selectedLocation: null };

const LOCATION_TYPES: LocationType[] = ['landmark', 'street', 'area', 'district'];
const LOCATION_ACCURACIES: LocationAccuracy[] = [
  'exact',
  'centroid',
  'area_center',
  'representative_point'
];

export const createTripLocationFromInput = (inputValue: string): TripLocationSelection =>
  inputValue.trim()
    ? { status: 'unresolved', inputValue, selectedLocation: null }
    : { status: 'empty', inputValue, selectedLocation: null };

export const isValidLocationCoordinates = (location: unknown): boolean => {
  if (typeof location !== 'object' || location === null) return false;

  const candidate = location as Record<string, unknown>;
  const { latitude, longitude } = candidate;
  return (
    typeof latitude === 'number' &&
    Number.isFinite(latitude) &&
    latitude >= -90 &&
    latitude <= 90 &&
    typeof longitude === 'number' &&
    Number.isFinite(longitude) &&
    longitude >= -180 &&
    longitude <= 180
  );
};

export const isValidLocationItem = (location: unknown): location is LocationItem => {
  if (typeof location !== 'object' || location === null) return false;

  const candidate = location as Record<string, unknown>;
  return (
    typeof candidate.id === 'string' &&
    candidate.id.trim().length > 0 &&
    typeof candidate.name === 'string' &&
    candidate.name.trim().length > 0 &&
    typeof candidate.display_name === 'string' &&
    candidate.display_name.trim().length > 0 &&
    typeof candidate.district === 'string' &&
    typeof candidate.source === 'string' &&
    LOCATION_TYPES.includes(candidate.type as LocationType) &&
    LOCATION_ACCURACIES.includes(candidate.accuracy as LocationAccuracy) &&
    isValidLocationCoordinates(candidate)
  );
};

export const createSelectedTripLocation = (location: unknown): TripLocationSelection => {
  if (isValidLocationItem(location)) {
    return {
      status: 'selected',
      inputValue: location.display_name,
      selectedLocation: location
    };
  }

  const candidate = typeof location === 'object' && location !== null
    ? location as Record<string, unknown>
    : {};
  const inputValue = typeof candidate.display_name === 'string'
    ? candidate.display_name
    : typeof candidate.name === 'string'
      ? candidate.name
      : '';
  return createTripLocationFromInput(inputValue);
};

/** Converts a verified matching-place record into the same resolved location model
 * used by the routing pipeline. Coordinates are preserved; no geocoding is implied. */
export const createTripLocationFromPlace = (place: {
  id: string;
  name: string;
  address?: string | null;
  district?: string | null;
  latitude?: number | null;
  longitude?: number | null;
}): TripLocationSelection => createSelectedTripLocation({
  id: `place:${place.id}`,
  name: place.name,
  display_name: place.address?.trim() || place.name,
  district: place.district?.trim() || 'TP. Hồ Chí Minh',
  latitude: place.latitude,
  longitude: place.longitude,
  type: 'landmark',
  accuracy: 'exact',
  source: 'verified_matching_place'
});

export const isResolvedTripLocation = (
  selection: TripLocationSelection
): selection is Extract<TripLocationSelection, { status: 'selected' }> =>
  selection.status === 'selected' && isValidLocationItem(selection.selectedLocation);

export const getResolvedTripLocations = (
  origin: TripLocationSelection,
  destination: TripLocationSelection
): { origin: LocationItem; destination: LocationItem } | null => {
  if (!isResolvedTripLocation(origin) || !isResolvedTripLocation(destination)) return null;
  return { origin: origin.selectedLocation, destination: destination.selectedLocation };
};

export const swapTripLocationSelections = (
  origin: TripLocationSelection,
  destination: TripLocationSelection
): [TripLocationSelection, TripLocationSelection] => [destination, origin];

const LOCATION_ACCURACY_INFO: Record<
  LocationAccuracy,
  { label: string; detail: string; approximate: boolean }
> = {
  exact: {
    label: 'Điểm cụ thể',
    detail: 'Tọa độ thuộc về một địa điểm cụ thể.',
    approximate: false
  },
  centroid: {
    label: 'Tâm hành chính (gần đúng)',
    detail: 'Tọa độ là tâm hành chính của quận/huyện, không phải địa chỉ cụ thể.',
    approximate: true
  },
  area_center: {
    label: 'Điểm đại diện khu vực',
    detail: 'Tọa độ đại diện cho khu vực, không phải địa chỉ cụ thể.',
    approximate: true
  },
  representative_point: {
    label: 'Điểm đại diện trên đường',
    detail: 'Tọa độ là một điểm đại diện trên tuyến đường, không phải số nhà hay địa chỉ cụ thể.',
    approximate: true
  }
};

export const getLocationAccuracyInfo = (accuracy: LocationAccuracy) =>
  LOCATION_ACCURACY_INFO[accuracy];
