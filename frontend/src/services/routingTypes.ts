export interface RouteCoordinate {
  latitude: number;
  longitude: number;
}

export interface RoutingRequest {
  origin: RouteCoordinate;
  destination: RouteCoordinate;
}

export interface GeoJSONLineString {
  type: 'LineString';
  coordinates: [number, number][];
}

export interface RoutingProviderMetadata {
  name: 'OSRM';
  profile: 'driving';
}

export interface RoutingResult {
  origin: RouteCoordinate;
  destination: RouteCoordinate;
  geometry: GeoJSONLineString;
  distance_meters: number;
  duration_seconds: number;
  provider: RoutingProviderMetadata;
}
