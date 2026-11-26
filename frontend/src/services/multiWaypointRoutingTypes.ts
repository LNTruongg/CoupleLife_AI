import type { RouteCoordinate } from './routingTypes.ts';

export type MultiWaypointRole = 'origin' | 'intermediate' | 'destination';

export interface MultiWaypointRequestStop {
  waypoint_id: string;
  role: MultiWaypointRole;
  coordinate: RouteCoordinate;
}

export interface MultiWaypointRoutingRequest {
  request_id: string;
  waypoints: MultiWaypointRequestStop[];
}

export interface MultiWaypointGeoJSONLineString {
  type: 'LineString';
  coordinates: [number, number][];
}

export interface MultiWaypointProviderMetadata {
  name: 'OSRM';
  profile: 'driving';
}

export interface MultiWaypointResolvedStop {
  waypoint_id: string;
  role: MultiWaypointRole;
  order: number;
  original_coordinate: RouteCoordinate;
  snapped_coordinate: RouteCoordinate | null;
  snap_distance_meters: number | null;
}

export interface MultiWaypointRouteLeg {
  leg_index: number;
  origin_waypoint_id: string;
  destination_waypoint_id: string;
  geometry: MultiWaypointGeoJSONLineString;
  distance_meters: number;
  duration_seconds: number;
}

export interface MultiWaypointRoutingResult {
  request_id: string;
  status: 'success';
  provider: MultiWaypointProviderMetadata;
  geometry: MultiWaypointGeoJSONLineString;
  distance_meters: number;
  duration_seconds: number;
  waypoints: MultiWaypointResolvedStop[];
  legs: MultiWaypointRouteLeg[];
}
