import type { RoutePoiCandidate } from './routePoiTypes.ts';

export interface RoutePoiSelectionCandidate {
  selectionId: string;
  candidate: RoutePoiCandidate;
}

export interface RoutePoiSelectionState {
  candidates: readonly RoutePoiSelectionCandidate[];
  selectedIds: readonly string[];
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isCoordinatePosition(value: unknown): value is [number, number] {
  return Array.isArray(value)
    && value.length === 2
    && typeof value[0] === 'number'
    && Number.isFinite(value[0])
    && value[0] >= -180
    && value[0] <= 180
    && typeof value[1] === 'number'
    && Number.isFinite(value[1])
    && value[1] >= -90
    && value[1] <= 90;
}

export function isSelectableRoutePoiCandidate(value: unknown): value is RoutePoiCandidate {
  if (!isRecord(value)) return false;

  const optionalTextFields = [
    'poi_id',
    'name',
    'category',
    'address',
    'district'
  ];
  return (
    typeof value.latitude === 'number'
    && Number.isFinite(value.latitude)
    && value.latitude >= -90
    && value.latitude <= 90
    && typeof value.longitude === 'number'
    && Number.isFinite(value.longitude)
    && value.longitude >= -180
    && value.longitude <= 180
    && typeof value.distance_to_route_meters === 'number'
    && Number.isFinite(value.distance_to_route_meters)
    && value.distance_to_route_meters >= 0
    && isCoordinatePosition(value.nearest_route_coordinate)
    && typeof value.nearest_segment_index === 'number'
    && Number.isSafeInteger(value.nearest_segment_index)
    && value.nearest_segment_index >= 0
    && optionalTextFields.every((field) =>
      value[field] === undefined || value[field] === null || typeof value[field] === 'string'
    )
  );
}

function normalizeText(value: string | null | undefined): string {
  return value?.trim().toLocaleLowerCase() ?? '';
}

function getCandidateIdentity(candidate: RoutePoiCandidate): string {
  return JSON.stringify([
    candidate.poi_id?.trim() || null,
    candidate.latitude,
    candidate.longitude,
    normalizeText(candidate.name),
    normalizeText(candidate.category),
    normalizeText(candidate.address),
    normalizeText(candidate.district)
  ]);
}

export function createRoutePoiCandidateSelectionIds(candidates: readonly unknown[]): (string | null)[] {
  return candidates.map((candidate) => {
    if (!isSelectableRoutePoiCandidate(candidate)) return null;

    // Distinct records sharing poi_id differ by location/details; exact duplicates represent one selectable stop.
    return `route-poi:${getCandidateIdentity(candidate)}`;
  });
}

export function createRoutePoiMarkerKey(candidate: RoutePoiCandidate): string | null {
  if (!isSelectableRoutePoiCandidate(candidate)) return null;

  const identity = candidate.poi_id?.trim()
    ? ['poi', candidate.poi_id.trim(), candidate.latitude, candidate.longitude]
    : [
      'place',
      candidate.latitude,
      candidate.longitude,
      normalizeText(candidate.name),
      normalizeText(candidate.category),
      normalizeText(candidate.address),
      normalizeText(candidate.district)
    ];
  return `route-poi-marker:${JSON.stringify(identity)}`;
}

function getValidCandidates(
  candidates: readonly RoutePoiSelectionCandidate[]
): RoutePoiSelectionCandidate[] {
  const seen = new Set<string>();
  return candidates.filter(({ selectionId, candidate }) => {
    if (
      typeof selectionId !== 'string'
      || selectionId.length === 0
      || !isSelectableRoutePoiCandidate(candidate)
      || seen.has(selectionId)
    ) {
      return false;
    }
    seen.add(selectionId);
    return true;
  });
}

export function createRoutePoiSelectionCandidates(
  candidates: readonly unknown[]
): RoutePoiSelectionCandidate[] {
  const selectionIds = createRoutePoiCandidateSelectionIds(candidates);
  return candidates.flatMap((candidate, index) => {
    const selectionId = selectionIds[index];
    if (!selectionId || !isSelectableRoutePoiCandidate(candidate)) return [];
    return [{ selectionId, candidate }];
  });
}

export function createRoutePoiSelectionState(
  candidates: readonly RoutePoiSelectionCandidate[] = []
): RoutePoiSelectionState {
  return {
    candidates: getValidCandidates(candidates),
    selectedIds: []
  };
}

export function reconcileRoutePoiSelection(
  state: RoutePoiSelectionState,
  candidates: readonly RoutePoiSelectionCandidate[]
): RoutePoiSelectionState {
  const validCandidates = getValidCandidates(candidates);
  const availableIds = new Set(validCandidates.map(({ selectionId }) => selectionId));
  return {
    candidates: validCandidates,
    selectedIds: state.selectedIds.filter((selectionId) => availableIds.has(selectionId))
  };
}

export function selectRoutePoi(
  state: RoutePoiSelectionState,
  selectionId: string
): RoutePoiSelectionState {
  if (
    state.selectedIds.includes(selectionId)
    || !state.candidates.some((item) => item.selectionId === selectionId)
  ) {
    return state;
  }
  return { ...state, selectedIds: [...state.selectedIds, selectionId] };
}

export function deselectRoutePoi(
  state: RoutePoiSelectionState,
  selectionId: string
): RoutePoiSelectionState {
  if (!state.selectedIds.includes(selectionId)) return state;
  return {
    ...state,
    selectedIds: state.selectedIds.filter((selectedId) => selectedId !== selectionId)
  };
}

export function toggleRoutePoiSelection(
  state: RoutePoiSelectionState,
  selectionId: string
): RoutePoiSelectionState {
  if (!state.candidates.some((item) => item.selectionId === selectionId)) return state;
  return state.selectedIds.includes(selectionId)
    ? deselectRoutePoi(state, selectionId)
    : selectRoutePoi(state, selectionId);
}

export function getSelectedRoutePois(
  state: RoutePoiSelectionState
): RoutePoiSelectionCandidate[] {
  const candidatesById = new Map(
    state.candidates.map((item) => [item.selectionId, item] as const)
  );
  return state.selectedIds.flatMap((selectionId) => {
    const candidate = candidatesById.get(selectionId);
    return candidate ? [candidate] : [];
  });
}

export function resetRoutePoiSelection(): RoutePoiSelectionState {
  return createRoutePoiSelectionState();
}
