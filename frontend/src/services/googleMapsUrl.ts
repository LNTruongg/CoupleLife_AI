export interface GoogleMapsPlaceLocation {
  name: string;
  district?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  googlePlaceId?: string | null;
}

const hasValidCoordinates = (place: GoogleMapsPlaceLocation): boolean =>
  typeof place.latitude === 'number' && Number.isFinite(place.latitude) &&
  place.latitude >= -90 && place.latitude <= 90 &&
  typeof place.longitude === 'number' && Number.isFinite(place.longitude) &&
  place.longitude >= -180 && place.longitude <= 180;

const formatLocation = (place: GoogleMapsPlaceLocation): string => {
  if (hasValidCoordinates(place)) {
    return `${place.latitude!.toFixed(6)},${place.longitude!.toFixed(6)}`;
  }

  const district = place.district ? `, ${place.district}` : '';
  return `${place.name}${district}, TP. Hồ Chí Minh`;
};

const encodeLocation = (location: string): string => encodeURIComponent(location);

const hasVerifiedPlaceId = (place: GoogleMapsPlaceLocation): boolean =>
  typeof place.googlePlaceId === 'string' && place.googlePlaceId.trim().length > 0;

const buildSearchUrl = (place: GoogleMapsPlaceLocation): string => {
  const query = encodeLocation(formatLocation(place));
  const placeId = hasVerifiedPlaceId(place)
    ? `&query_place_id=${encodeURIComponent(place.googlePlaceId!.trim())}`
    : '';
  return `https://www.google.com/maps/search/?api=1&query=${query}${placeId}`;
};

/** Builds a Google Maps Universal URL without inventing coordinates. */
export const buildGoogleMapsRouteUrl = (places: GoogleMapsPlaceLocation[]): string => {
  if (places.length === 0) return 'https://www.google.com/maps';

  if (places.length === 1) {
    return buildSearchUrl(places[0]);
  }

  const origin = encodeLocation(formatLocation(places[0]));
  const destination = encodeLocation(formatLocation(places[places.length - 1]));
  const waypoints = places.slice(1, -1).map(formatLocation);
  const waypointParam = waypoints.length > 0
    ? `&waypoints=${encodeLocation(waypoints.join('|'))}`
    : '';
  const destinationPlaceParam = hasVerifiedPlaceId(places[places.length - 1])
    ? `&destination_place_id=${encodeURIComponent(places[places.length - 1].googlePlaceId!.trim())}`
    : '';
  const intermediatePlaces = places.slice(1, -1);
  const waypointPlaceParam = intermediatePlaces.length > 0 && intermediatePlaces.every(hasVerifiedPlaceId)
    ? `&waypoint_place_ids=${encodeURIComponent(intermediatePlaces.map((place) => place.googlePlaceId!.trim()).join('|'))}`
    : '';

  return `https://www.google.com/maps/dir/?api=1&origin=${origin}&destination=${destination}${destinationPlaceParam}${waypointParam}${waypointPlaceParam}`;
};
