import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { TripLocationSelection } from './locationResolution.ts';
import type { RoutePoiCandidate } from '../../services/routePoiTypes.ts';
import type { RoutePoiDiscoveryState } from '../../services/routePoiLifecycle.ts';
import type {
  MultiWaypointRoutingState
} from '../../services/multiWaypointRoutingLifecycle.ts';
import { isMultiWaypointRoutingStateCurrent } from '../../services/multiWaypointRoutingLifecycle.ts';
import type { RoutingResult } from '../../services/routingTypes.ts';
import {
  createRoutePoiDisplayItems,
  createRoutePoiMapItems,
  createSelectedRoutePoiMarkerKeys,
  type RoutePoiDisplayItem
} from './routePoiPresentation.ts';
import {
  createRoutePoiCandidateSelectionIds,
  createRoutePoiSelectionState,
  deselectRoutePoi,
  reconcileRoutePoiSelection,
  selectRoutePoi,
  toggleRoutePoiSelection,
  type RoutePoiSelectionCandidate,
  type RoutePoiSelectionState
} from '../../services/routePoiSelection.ts';
import {
  createRouteItineraryDraft,
  type RouteItineraryDraft,
  type RouteItineraryPoiStop
} from '../../services/routeItinerary.ts';
import { MAX_MULTI_WAYPOINTS } from '../../services/multiWaypointRoutingApi.ts';
import { createMapRoutePresentation, type MapRoutePresentation } from './multiWaypointMapPresentation.ts';
import {
  optimizeIntermediateStops,
  reorderSelectedStopIds
} from '../../services/routeItineraryOptimizer.ts';
import {
  generateRouteItineraryPlan,
  type RouteItineraryPlan
} from '../../services/routeItineraryPlanning.ts';
import {
  analyzeAndProposeItineraryAdjustments,
  type ItineraryAdjustmentProposal,
  type ItineraryConflictAnalysis
} from '../../services/routeItineraryConflicts.ts';
import {
  refineItineraryWithAi,
  type ItineraryRefineRequest,
  type ItineraryRefineResponse,
  type RefinementCandidatePoi,
  type RefinementRecommendation
} from '../../services/aiItineraryRefinementApi.ts';
import {
  canApplyGooglePlaceResolution,
  googlePlacePoiFingerprint,
  resolveSelectedGooglePlaces,
  selectUnresolvedGooglePlacePois,
  type CachedGooglePlaceResolution,
  type GooglePlaceResolutionResult
} from '../../services/googlePlacesIdentityApi.ts';
import { buildGoogleMapsRouteUrl } from '../../services/googleMapsUrl.ts';

export interface UseRouteItineraryWorkflowProps {
  route: RoutingResult;
  routeRequestKey: string;
  expectedDiscoveryRequestKey: string | null;
  origin: TripLocationSelection;
  destination: TripLocationSelection;
  discovery: RoutePoiDiscoveryState;
  multiWaypointRoutingState: MultiWaypointRoutingState;
  multiWaypointContextKey: string;
  onRetry: () => void;
  onInvalidateMultiWaypointRoute: () => void;
  onMultiWaypointDraftContextChange: (draftId: string | null, contextKey: string) => void;
  onCalculateMultiWaypointRoute: (draft: RouteItineraryDraft, contextKey: string) => void;
  initialStartTime?: string;
  initialAvailableDurationHours?: number | null;
  initialCoupleBudget?: number | null;
  initialSelectedStopIds?: string[];
  initialCustomVisitDurations?: Record<string, number>;
  planDate?: string;
  transportationMode?: string;
  datePreferences?: string[];
  planningNotes?: string;
}

export type ItineraryOrderingMode = 'auto' | 'manual';

function isValidDraftForGoogleResolution(draft: RouteItineraryDraft): boolean {
  return draft.validation.status === 'valid' && draft.stops.length >= 2;
}

function refinementPoiToRouteCandidate(
  refPoi: RefinementCandidatePoi,
  fallbackCoords?: { lat: number; lon: number }
): RoutePoiCandidate {
  const lat = refPoi.latitude ?? fallbackCoords?.lat ?? 10.77;
  const lon = refPoi.longitude ?? fallbackCoords?.lon ?? 106.69;
  return {
    poi_id: refPoi.poi_id,
    name: refPoi.name,
    category: refPoi.category ?? 'Quán ăn',
    address: refPoi.address ?? null,
    district: refPoi.district ?? null,
    latitude: lat,
    longitude: lon,
    price_min: refPoi.price_min ?? null,
    price_max: refPoi.price_max ?? null,
    price_mid: refPoi.price_min && refPoi.price_max ? (refPoi.price_min + refPoi.price_max) / 2 : null,
    community_stars: refPoi.rating ?? 4.5,
    review_count: refPoi.review_count ?? 10,
    opening_hours: refPoi.opening_hours ?? null,
    distance_to_route_meters: refPoi.route_proximity_meters ?? 0,
    nearest_route_coordinate: [lon, lat],
    nearest_segment_index: 0,
    route_progress: refPoi.route_progress ?? 0.5
  };
}

export function useRouteItineraryWorkflow({
  route,
  routeRequestKey,
  expectedDiscoveryRequestKey,
  origin,
  destination,
  discovery,
  multiWaypointRoutingState,
  multiWaypointContextKey,
  onRetry: _onRetry,
  onInvalidateMultiWaypointRoute,
  onMultiWaypointDraftContextChange,
  onCalculateMultiWaypointRoute,
  initialStartTime,
  initialAvailableDurationHours,
  initialCoupleBudget,
  initialSelectedStopIds,
  initialCustomVisitDurations,
  planDate,
  transportationMode,
  datePreferences = [],
  planningNotes
}: UseRouteItineraryWorkflowProps) {
  const cardRefs = useRef(new Map<string, HTMLElement>());

  const response = discovery.status === 'success' || discovery.status === 'empty'
    ? discovery.response
    : null;

  const items: RoutePoiDisplayItem[] = useMemo(
    () => createRoutePoiDisplayItems(response?.candidates ?? []),
    [response?.candidates]
  );

  const [extraAiCandidates, setExtraAiCandidates] = useState<RoutePoiSelectionCandidate[]>([]);

  const selectionCandidates = useMemo(() => {
    const base = items.flatMap((item) =>
      item.selectionId
        ? [{ selectionId: item.selectionId, candidate: item.candidate }]
        : []
    );
    const seen = new Set(base.map((b) => b.selectionId));
    const extras = extraAiCandidates.filter((extra) => !seen.has(extra.selectionId));
    return [...base, ...extras];
  }, [items, extraAiCandidates]);

  const allDisplayItems = useMemo(() => {
    const extraItems = createRoutePoiDisplayItems(extraAiCandidates.map((c) => c.candidate));
    return [...items, ...extraItems];
  }, [items, extraAiCandidates]);

  const mapItems: RoutePoiDisplayItem[] = useMemo(
    () => createRoutePoiMapItems(allDisplayItems),
    [allDisplayItems]
  );

  const restoredInitialStopIdsRef = useRef<string[] | null>(
    initialSelectedStopIds && initialSelectedStopIds.length > 0 ? initialSelectedStopIds : null
  );

  useEffect(() => {
    if (initialSelectedStopIds && initialSelectedStopIds.length > 0) {
      restoredInitialStopIdsRef.current = initialSelectedStopIds;
    }
  }, [initialSelectedStopIds]);

  const [selectionState, setSelectionState] = useState<RoutePoiSelectionState>(
    () => createRoutePoiSelectionState(selectionCandidates)
  );
  const [orderingMode, setOrderingMode] = useState<ItineraryOrderingMode>('auto');
  const autoSelectedDiscoveryKeyRef = useRef<string | null>(null);
  const [googlePlaceIds, setGooglePlaceIds] = useState<Record<string, string>>({});
  const googleResolutionKeyRef = useRef<string | null>(null);
  const googleResolutionCacheRef = useRef(new Map<string, CachedGooglePlaceResolution>());

  const selectionCandidatesForActions = discovery.status === 'loading'
    ? selectionState.candidates
    : selectionCandidates;

  const currentSelectionState = useMemo(
    () => (discovery.status === 'loading' || (discovery.status === 'idle' && restoredInitialStopIdsRef.current !== null))
      ? selectionState
      : reconcileRoutePoiSelection(selectionState, selectionCandidates),
    [selectionState, selectionCandidates, discovery.status]
  );

  const candidatesBySelectionId = useMemo(
    () => new Map(selectionCandidates.map(({ selectionId, candidate }) => [selectionId, candidate] as const)),
    [selectionCandidates]
  );

  const selectedIds = useMemo(
    () => new Set(currentSelectionState.selectedIds),
    [currentSelectionState.selectedIds]
  );

  const optimizeSelectedIds = useCallback((ids: readonly string[]) => {
    const originCoord = origin.status === 'selected'
      ? { latitude: origin.selectedLocation.latitude, longitude: origin.selectedLocation.longitude }
      : route.origin;
    const destinationCoord = destination.status === 'selected'
      ? { latitude: destination.selectedLocation.latitude, longitude: destination.selectedLocation.longitude }
      : route.destination;
    return optimizeIntermediateStops(
      ids,
      selectionCandidatesForActions,
      originCoord,
      destinationCoord
    ).optimizedIds;
  }, [destination, origin, route, selectionCandidatesForActions]);

  const effectiveDiscovery: RoutePoiDiscoveryState = useMemo(() => {
    if (discovery.status !== 'success' && discovery.status !== 'empty') {
      return discovery;
    }
    const baseCandidates = discovery.response?.candidates ?? [];
    const basePoiIds = new Set(baseCandidates.map((c) => c.poi_id).filter(Boolean));
    const baseSelectionIds = new Set(createRoutePoiCandidateSelectionIds(baseCandidates));

    const extrasToAdd: RoutePoiCandidate[] = [];
    for (const extra of extraAiCandidates) {
      const extraPid = extra.candidate.poi_id;
      if (
        (extraPid && basePoiIds.has(extraPid))
        || baseSelectionIds.has(extra.selectionId)
      ) {
        continue;
      }
      extrasToAdd.push(extra.candidate);
      baseSelectionIds.add(extra.selectionId);
      if (extraPid) basePoiIds.add(extraPid);
    }

    if (extrasToAdd.length === 0) return discovery;

    const mergedCandidates = [...baseCandidates, ...extrasToAdd];
    return {
      ...discovery,
      response: {
        ...discovery.response!,
        candidates: mergedCandidates,
        candidate_count: mergedCandidates.length,
        corridor_radius_meters: discovery.response!.corridor_radius_meters
      }
    };
  }, [discovery, extraAiCandidates]);

  const itineraryDraft: RouteItineraryDraft = useMemo(
    () => createRouteItineraryDraft({
      origin,
      destination,
      route,
      routeRequestKey,
      expectedDiscoveryRequestKey,
      discovery: effectiveDiscovery,
      selection: currentSelectionState
    }),
    [
      origin,
      destination,
      route,
      routeRequestKey,
      expectedDiscoveryRequestKey,
      effectiveDiscovery,
      currentSelectionState
    ]
  );

  useEffect(() => {
    if (!isValidDraftForGoogleResolution(itineraryDraft)) {
      setGooglePlaceIds({});
      googleResolutionKeyRef.current = null;
      googleResolutionCacheRef.current.clear();
      return;
    }
    const selectedPois = itineraryDraft.stops
      .filter((stop): stop is RouteItineraryPoiStop => stop.stopType === 'poi')
      .map((stop) => {
        const candidate = candidatesBySelectionId.get(stop.selectionId);
        return candidate ? {
          poi_id: stop.selectionId,
          name: candidate.name ?? stop.name,
          latitude: candidate.latitude,
          longitude: candidate.longitude,
          category: candidate.category,
          address: candidate.address ?? candidate.district
        } : null;
      })
      .filter((value): value is NonNullable<typeof value> => value !== null);
    const fingerprints = new Map(
      selectedPois.map((poi) => [poi.poi_id, googlePlacePoiFingerprint(poi)] as const)
    );
    for (const cachedPoiId of googleResolutionCacheRef.current.keys()) {
      if (!fingerprints.has(cachedPoiId)) {
        googleResolutionCacheRef.current.delete(cachedPoiId);
      }
    }
    const pendingPois = selectUnresolvedGooglePlacePois(selectedPois, googleResolutionCacheRef.current);
    const key = JSON.stringify(selectedPois.map((poi) => [poi.poi_id, fingerprints.get(poi.poi_id)]));
    if (googleResolutionKeyRef.current === key) return;
    googleResolutionKeyRef.current = key;

    const matchedCachedResults = () => Object.fromEntries(
      selectedPois
        .map((poi) => googleResolutionCacheRef.current.get(poi.poi_id)?.result)
        .filter((result): result is GooglePlaceResolutionResult =>
          Boolean(result && result.status === 'matched' && result.google_place_id)
        )
        .map((result) => [result.poi_id, result.google_place_id!])
    );

    if (pendingPois.length === 0) {
      setGooglePlaceIds(matchedCachedResults());
      return;
    }

    const controller = new AbortController();
    const requestKey = key;
    void resolveSelectedGooglePlaces(pendingPois, controller.signal)
      .then((results) => {
        if (!canApplyGooglePlaceResolution(requestKey, googleResolutionKeyRef.current, controller.signal)) return;
        results.forEach((result) => {
          const fingerprint = fingerprints.get(result.poi_id);
          if (fingerprint) {
            googleResolutionCacheRef.current.set(result.poi_id, { fingerprint, result });
          }
        });
        setGooglePlaceIds(matchedCachedResults());
      })
      .catch(() => {
        if (canApplyGooglePlaceResolution(requestKey, googleResolutionKeyRef.current, controller.signal)) {
          setGooglePlaceIds(matchedCachedResults());
        }
      });
    return () => controller.abort();
  }, [itineraryDraft, candidatesBySelectionId]);

  const googleMapsUrl = useMemo(() => {
    if (!isValidDraftForGoogleResolution(itineraryDraft)) return undefined;
    return buildGoogleMapsRouteUrl(itineraryDraft.stops.map((stop) => ({
      name: stop.name,
      latitude: stop.coordinate.latitude,
      longitude: stop.coordinate.longitude,
      googlePlaceId: stop.stopType === 'poi' ? googlePlaceIds[stop.selectionId] ?? null : null
    })));
  }, [itineraryDraft, googlePlaceIds]);

  const isDraftValid = itineraryDraft.validation.status === 'valid';
  const draftIdForLifecycle = isDraftValid ? itineraryDraft.id : null;

  const currentMultiWaypointState: MultiWaypointRoutingState = isDraftValid && isMultiWaypointRoutingStateCurrent(
    multiWaypointRoutingState,
    itineraryDraft.id,
    multiWaypointContextKey
  )
    ? multiWaypointRoutingState
    : { status: 'idle' };

  const mapRoutePresentation: MapRoutePresentation = useMemo(
    () => createMapRoutePresentation(
      route,
      itineraryDraft,
      currentMultiWaypointState,
      multiWaypointContextKey
    ),
    [route, itineraryDraft, currentMultiWaypointState, multiWaypointContextKey]
  );

  const canCalculateMultiWaypointRoute = isDraftValid
    && itineraryDraft.stops.length <= MAX_MULTI_WAYPOINTS
    && (discovery.status === 'success' || discovery.status === 'empty')
    && Boolean(expectedDiscoveryRequestKey);

  const selectedMarkerKeys = useMemo(() => {
    const currentItinerarySelectionIds = new Set(
      itineraryDraft.stops
        .filter((stop) => stop.stopType === 'poi')
        .map((stop) => stop.selectionId)
        .filter((selectionId): selectionId is string => Boolean(selectionId))
    );
    return createSelectedRoutePoiMarkerKeys(allDisplayItems, currentItinerarySelectionIds);
  }, [allDisplayItems, itineraryDraft.stops]);

  const [focusedRoutePoiMarkerKey, setFocusedRoutePoiMarkerKey] = useState<string | null>(null);

  useEffect(() => {
    if (discovery.status === 'loading') return;
    if (restoredInitialStopIdsRef.current && (discovery.status === 'success' || discovery.status === 'empty') && selectionCandidates.length > 0) {
      const idsToRestore = restoredInitialStopIdsRef.current;
      const availableIds = new Set(selectionCandidates.map(({ selectionId }) => selectionId));
      const matchedIds = idsToRestore.filter((id) => availableIds.has(id));
      if (matchedIds.length > 0) {
        restoredInitialStopIdsRef.current = null;
        setSelectionState({
          candidates: selectionCandidates,
          selectedIds: matchedIds
        });
        return;
      }
    }
    onInvalidateMultiWaypointRoute();
    setSelectionState((current) => reconcileRoutePoiSelection(current, selectionCandidates));
  }, [selectionCandidates, discovery.status, onInvalidateMultiWaypointRoute]);

  useEffect(() => {
    onMultiWaypointDraftContextChange(draftIdForLifecycle, multiWaypointContextKey);
  }, [
    draftIdForLifecycle,
    multiWaypointContextKey,
    onMultiWaypointDraftContextChange
  ]);

  // Recalculate route when intermediate stops change
  useEffect(() => {
    if (!isDraftValid || discovery.status === 'loading') return;

    if (itineraryDraft.selectedPoiCount === 0) {
      if (multiWaypointRoutingState.status !== 'idle') {
        onInvalidateMultiWaypointRoute();
      }
      return;
    }

    if (
      canCalculateMultiWaypointRoute
      && !isMultiWaypointRoutingStateCurrent(multiWaypointRoutingState, itineraryDraft.id, multiWaypointContextKey)
      && multiWaypointRoutingState.status !== 'loading'
    ) {
      const timer = setTimeout(() => {
        onCalculateMultiWaypointRoute(itineraryDraft, multiWaypointContextKey);
      }, 150);
      return () => clearTimeout(timer);
    }
  }, [
    itineraryDraft,
    isDraftValid,
    discovery.status,
    canCalculateMultiWaypointRoute,
    multiWaypointRoutingState,
    multiWaypointContextKey,
    onCalculateMultiWaypointRoute,
    onInvalidateMultiWaypointRoute
  ]);

  useEffect(() => {
    if (
      focusedRoutePoiMarkerKey
      && !mapItems.some((item) => item.markerKey === focusedRoutePoiMarkerKey)
    ) {
      setFocusedRoutePoiMarkerKey(null);
    }
  }, [focusedRoutePoiMarkerKey, mapItems]);

  const handleMarkerSelection = useCallback((selectionId: string) => {
    const item = items.find((candidate) => candidate.selectionId === selectionId);
    if (!item?.selectionId) return;
    setSelectionState((current) => {
      const next = selectRoutePoi(
        reconcileRoutePoiSelection(current, selectionCandidatesForActions),
        selectionId
      );
      return orderingMode === 'auto'
        ? { ...next, selectedIds: optimizeSelectedIds(next.selectedIds) }
        : next;
    });
    setFocusedRoutePoiMarkerKey(item.markerKey);
    requestAnimationFrame(() => {
      cardRefs.current.get(item.key)?.scrollIntoView({ block: 'nearest' });
    });
  }, [items, optimizeSelectedIds, orderingMode, selectionCandidatesForActions]);

  const handleCardToggle = useCallback((selectionId: string, markerKey: string) => {
    setSelectionState((current) => {
      const next = toggleRoutePoiSelection(
        reconcileRoutePoiSelection(current, selectionCandidatesForActions),
        selectionId
      );
      return orderingMode === 'auto'
        ? { ...next, selectedIds: optimizeSelectedIds(next.selectedIds) }
        : next;
    });
    setFocusedRoutePoiMarkerKey(markerKey);
  }, [optimizeSelectedIds, orderingMode, selectionCandidatesForActions]);

  const handleRemoveSelected = useCallback((selectionId: string, markerKey?: string) => {
    setSelectionState((current) => {
      const next = deselectRoutePoi(
        reconcileRoutePoiSelection(current, selectionCandidatesForActions),
        selectionId
      );
      return orderingMode === 'auto'
        ? { ...next, selectedIds: optimizeSelectedIds(next.selectedIds) }
        : next;
    });
    if (markerKey) {
      setFocusedRoutePoiMarkerKey((current) => current === markerKey ? null : current);
    }
  }, [optimizeSelectedIds, orderingMode, selectionCandidatesForActions]);

  const handleReorderSelectedStop = useCallback((
    sourceSelectionId: string,
    targetSelectionId: string,
    placeAfter = false
  ) => {
    if (sourceSelectionId === targetSelectionId) return;
    setOrderingMode('manual');
    setSelectionState((current) => {
      const reconciled = reconcileRoutePoiSelection(current, selectionCandidatesForActions);
      const orderedIds = reorderSelectedStopIds(
        reconciled.selectedIds,
        sourceSelectionId,
        targetSelectionId,
        placeAfter
      );
      return orderedIds ? { ...reconciled, selectedIds: orderedIds } : reconciled;
    });
  }, [selectionCandidatesForActions]);

  const [optimizationNotice, setOptimizationNotice] = useState<string | null>(null);

  const handleOptimizeItinerary = useCallback(() => {
    setOrderingMode('auto');
    if (currentSelectionState.selectedIds.length < 2) return;
    const originCoord = origin.status === 'selected'
      ? { latitude: origin.selectedLocation.latitude, longitude: origin.selectedLocation.longitude }
      : route.origin;

    const destCoord = destination.status === 'selected'
      ? { latitude: destination.selectedLocation.latitude, longitude: destination.selectedLocation.longitude }
      : route.destination;

    const result = optimizeIntermediateStops(
      currentSelectionState.selectedIds,
      selectionCandidatesForActions,
      originCoord,
      destCoord
    );

    if (result.changed) {
      setSelectionState((current) => ({
        ...current,
        selectedIds: result.optimizedIds
      }));
      const savedMeters = Math.max(0, Math.round(result.originalDistanceMeters - result.optimizedDistanceMeters));
      if (savedMeters > 50) {
        setOptimizationNotice(`Đã tối ưu thứ tự điểm dừng (giảm ~${(savedMeters / 1000).toFixed(1)} km đường đi).`);
      } else {
        setOptimizationNotice('Đã tối ưu thứ tự điểm dừng thuận đường nhất từ A đến B.');
      }
    } else {
      setOptimizationNotice('Thứ tự các điểm dừng hiện tại đã là tối ưu.');
    }
  }, [currentSelectionState.selectedIds, selectionCandidatesForActions, origin, destination, route]);

  const [startTime, setStartTime] = useState<string>(initialStartTime ?? '18:00');
  const [availableDurationHours, setAvailableDurationHours] = useState<number | null>(
    initialAvailableDurationHours !== undefined ? initialAvailableDurationHours : 3
  );
  const [coupleBudget, setCoupleBudget] = useState<number | null>(
    initialCoupleBudget !== undefined ? initialCoupleBudget : 800000
  );
  const [customVisitDurations, setCustomVisitDurations] = useState<Record<string, number>>(
    () => initialCustomVisitDurations || {}
  );

  useEffect(() => {
    if (initialCustomVisitDurations && Object.keys(initialCustomVisitDurations).length > 0) {
      setCustomVisitDurations(initialCustomVisitDurations);
    }
  }, [initialCustomVisitDurations]);

  // Seed the first draft with grounded candidates so the unified output is
  // useful immediately. The discovery ranking is the recommendation order;
  // manual add/remove actions take over after this one-time seed.
  useEffect(() => {
    if (discovery.status !== 'success' || selectionCandidates.length === 0) return;
    if (autoSelectedDiscoveryKeyRef.current === discovery.requestKey) return;
    autoSelectedDiscoveryKeyRef.current = discovery.requestKey;

    if (restoredInitialStopIdsRef.current && restoredInitialStopIdsRef.current.length > 0) {
      const idsToRestore = restoredInitialStopIdsRef.current;
      const availableIds = new Set(selectionCandidates.map(({ selectionId }) => selectionId));
      const matchedIds = idsToRestore.filter((id) => availableIds.has(id));
      if (matchedIds.length > 0) {
        restoredInitialStopIdsRef.current = null;
        setSelectionState({
          candidates: selectionCandidates,
          selectedIds: matchedIds
        });
        return;
      }
    }

    const availableMinutes = initialAvailableDurationHours == null
      ? Number.POSITIVE_INFINITY
      : initialAvailableDurationHours * 60;
    const desiredCount = availableMinutes <= 120 ? 1 : availableMinutes <= 240 ? 2 : 3;
    const selectedIds = selectionCandidates
      .slice(0, Math.min(4, desiredCount, selectionCandidates.length))
      .map(({ selectionId }) => selectionId);

    setOrderingMode('auto');
    setSelectionState((current) => {
      const reconciled = reconcileRoutePoiSelection(current, selectionCandidates);
      const baseIds = reconciled.selectedIds.length > 0 ? reconciled.selectedIds : selectedIds;
      return { ...reconciled, selectedIds: optimizeSelectedIds(baseIds) };
    });
  }, [
    discovery.status,
    discovery.status === 'success' ? discovery.requestKey : null,
    selectionCandidates,
    initialAvailableDurationHours,
    optimizeSelectedIds,
    selectionCandidates
  ]);

  const handleSetVisitDuration = useCallback((selectionIdOrStopId: string, durationMinutes: number) => {
    setCustomVisitDurations((prev) => ({
      ...prev,
      [selectionIdOrStopId]: Math.max(15, Math.min(240, durationMinutes))
    }));
  }, []);

  const candidatesById = useMemo(() => {
    const map = new Map<string, RoutePoiCandidate>();
    items.forEach((item) => {
      if (item.selectionId) {
        map.set(item.selectionId, item.candidate);
      }
    });
    return map;
  }, [items]);

  const itineraryPlan: RouteItineraryPlan = useMemo(() => {
    return generateRouteItineraryPlan({
      draft: itineraryDraft,
      candidatesById,
      multiWaypointState: currentMultiWaypointState,
      fallbackRoute: route,
      startTime,
      availableDurationHours,
      configuredBudgetVnd: coupleBudget,
      partySize: 2,
      customVisitDurations
    });
  }, [
    itineraryDraft,
    candidatesById,
    currentMultiWaypointState,
    route,
    startTime,
    availableDurationHours,
    coupleBudget,
    customVisitDurations
  ]);

  const itineraryRevisionKey = useMemo(() => JSON.stringify({
    draftId: itineraryDraft.id,
    selectedIds: itineraryDraft.stops
      .filter((stop): stop is RouteItineraryPoiStop => stop.stopType === 'poi')
      .map((stop) => stop.selectionId),
    orderingMode,
    startTime,
    availableDurationHours,
    coupleBudget,
    customVisitDurations,
    routeState: currentMultiWaypointState.status === 'success'
      ? {
          status: currentMultiWaypointState.status,
          requestId: currentMultiWaypointState.requestId,
          distanceMeters: currentMultiWaypointState.result.distance_meters,
          durationSeconds: currentMultiWaypointState.result.duration_seconds
        }
      : currentMultiWaypointState.status
  }), [
    itineraryDraft.id,
    itineraryDraft.stops,
    orderingMode,
    startTime,
    availableDurationHours,
    coupleBudget,
    customVisitDurations,
    currentMultiWaypointState
  ]);

  const conflictAnalysis: ItineraryConflictAnalysis = useMemo(
    () => analyzeAndProposeItineraryAdjustments({
      draft: itineraryDraft,
      candidatesById,
      multiWaypointState: currentMultiWaypointState,
      fallbackRoute: route,
      startTime,
      availableDurationHours,
      configuredBudgetVnd: coupleBudget,
      partySize: 2,
      customVisitDurations,
      orderingMode,
      revisionKey: itineraryRevisionKey
    }),
    [
      itineraryDraft,
      candidatesById,
      currentMultiWaypointState,
      route,
      startTime,
      availableDurationHours,
      coupleBudget,
      customVisitDurations,
      orderingMode,
      itineraryRevisionKey
    ]
  );
  const [dismissedConflictProposalIds, setDismissedConflictProposalIds] = useState<Set<string>>(new Set());
  const [conflictProposalError, setConflictProposalError] = useState<string | null>(null);

  const handleRejectConflictProposal = useCallback((proposalId: string) => {
    setDismissedConflictProposalIds((current) => new Set([...current, proposalId]));
  }, []);

  const handleAcceptConflictProposal = useCallback((proposal: ItineraryAdjustmentProposal) => {
    if (proposal.baseRevision !== itineraryRevisionKey) {
      setConflictProposalError('Đề xuất đã cũ vì lịch trình vừa thay đổi.');
      return;
    }
    setConflictProposalError(null);
    setDismissedConflictProposalIds((current) => new Set([...current, proposal.id]));
    if (proposal.type === 'keep_current') return;
    if (proposal.type === 'change_start_time' && proposal.change.startTime) {
      setStartTime(proposal.change.startTime);
      return;
    }
    if (proposal.type === 'reduce_visit_duration' && proposal.change.selectionId && proposal.change.visitDurationMinutes) {
      handleSetVisitDuration(proposal.change.selectionId, proposal.change.visitDurationMinutes);
      return;
    }
    if (proposal.type === 'remove_poi' && proposal.change.selectionId) {
      handleRemoveSelected(proposal.change.selectionId);
      return;
    }
    if (proposal.type === 'reorder_stops' && proposal.change.orderedSelectionIds) {
      const currentIds = currentSelectionState.selectedIds;
      const nextIds = proposal.change.orderedSelectionIds;
      if (
        nextIds.length !== currentIds.length
        || new Set(nextIds).size !== nextIds.length
        || nextIds.some((id) => !currentIds.includes(id))
      ) {
        setConflictProposalError('Đề xuất thứ tự không còn phù hợp với các điểm dừng hiện tại.');
        return;
      }
      setOrderingMode('auto');
      setSelectionState((current) => ({
        ...reconcileRoutePoiSelection(current, selectionCandidatesForActions),
        selectedIds: nextIds
      }));
    }
  }, [
    currentSelectionState.selectedIds,
    handleRemoveSelected,
    handleSetVisitDuration,
    itineraryRevisionKey,
    selectionCandidatesForActions
  ]);

  // AI Itinerary Refinement State
  const [aiQuery, setAiQuery] = useState('');
  const [isAiRefining, setIsAiRefining] = useState(false);
  const [aiRefinementError, setAiRefinementError] = useState<string | null>(null);
  const [aiRefinementResult, setAiRefinementResult] = useState<ItineraryRefineResponse | null>(null);
  const [appliedRecIds, setAppliedRecIds] = useState<Set<string>>(new Set());
  const [dismissedRecIds, setDismissedRecIds] = useState<Set<string>>(new Set());

  const handleAiRefineSubmit = useCallback(async (queryToUse?: string) => {
    const q = (queryToUse ?? aiQuery).trim();
    if (!q) return;
    setIsAiRefining(true);
    setAiRefinementError(null);

    const originName = origin.status === 'selected' ? origin.selectedLocation.name : 'Điểm xuất phát A';
    const originCoord = origin.status === 'selected'
      ? { latitude: origin.selectedLocation.latitude, longitude: origin.selectedLocation.longitude }
      : route.origin;

    const destName = destination.status === 'selected' ? destination.selectedLocation.name : 'Điểm đến B';
    const destCoord = destination.status === 'selected'
      ? { latitude: destination.selectedLocation.latitude, longitude: destination.selectedLocation.longitude }
      : route.destination;

    const stopsById = new Map(itineraryDraft.stops.map((s) => [s.id, s]));

    const currentStopsPayload = itineraryPlan.stops
      .filter((item) => item.stopType === 'poi')
      .map((item, idx) => {
        const draftStop = stopsById.get(item.stopId);
        const category = draftStop && draftStop.stopType === 'poi' ? (draftStop.category ?? 'general') : 'general';
        return {
          stop_id: item.stopId,
          name: item.stopName,
          category,
          latitude: draftStop?.coordinate.latitude ?? 0,
          longitude: draftStop?.coordinate.longitude ?? 0,
          visit_duration_minutes: item.visitDurationMinutes,
          estimated_cost_vnd: item.estimatedCostVnd,
          price_status: item.priceStatus,
          opening_hours_raw: item.openingHoursRaw,
          opening_hours_status: item.openingHoursStatus,
          order_index: idx
        };
      });

    const candidatePoisPayload = items.slice(0, 15).map((item, idx) => ({
      poi_id: item.candidate.poi_id || item.selectionId || `cand-${idx}`,
      name: item.candidate.name || 'Địa điểm',
      category: item.candidate.category || 'general',
      latitude: item.candidate.latitude,
      longitude: item.candidate.longitude,
      rating: item.candidate.community_stars ?? item.candidate.ranking_score ?? null,
      review_count: item.candidate.review_count,
      price_min: item.candidate.price_min,
      price_max: item.candidate.price_max,
      route_proximity_meters: item.candidate.distance_to_route_meters,
      route_progress: item.candidate.route_progress,
      opening_hours: item.candidate.opening_hours
    }));

    const totalDistanceMeters = currentMultiWaypointState.status === 'success'
      ? currentMultiWaypointState.result.distance_meters
      : route.distance_meters;

    const refineReq: ItineraryRefineRequest = {
      user_query: q,
      origin: {
        name: originName,
        latitude: originCoord.latitude,
        longitude: originCoord.longitude
      },
      destination: {
        name: destName,
        latitude: destCoord.latitude,
        longitude: destCoord.longitude
      },
      current_stops: currentStopsPayload,
      candidate_pois: candidatePoisPayload,
      route_summary: {
        total_travel_minutes: itineraryPlan.summary.totalTravelMinutes,
        total_distance_meters: totalDistanceMeters
      },
      timeline_summary: {
        start_time: startTime,
        total_visit_minutes: itineraryPlan.summary.totalVisitMinutes,
        total_duration_minutes: itineraryPlan.summary.totalDurationMinutes,
        available_duration_minutes: availableDurationHours !== null ? availableDurationHours * 60 : null,
        time_constraint_status: itineraryPlan.summary.timeConstraintStatus
      },
      budget_summary: {
        total_estimated_cost_vnd: itineraryPlan.summary.totalEstimatedCostVnd,
        configured_budget_vnd: coupleBudget,
        budget_status: itineraryPlan.summary.budgetStatus
      },
      trip_context: {
        plan_date: planDate ?? null,
        transportation_mode: transportationMode ?? null,
        preferences: datePreferences,
        notes: planningNotes?.trim() || null
      }
    };

    try {
      const result = await refineItineraryWithAi(refineReq);
      setAiRefinementResult(result);
      setAppliedRecIds(new Set());
      setDismissedRecIds(new Set());
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Lỗi khi gọi AI Tinh chỉnh lịch trình.';
      setAiRefinementError(msg);
    } finally {
      setIsAiRefining(false);
    }
  }, [
    aiQuery,
    origin,
    destination,
    route,
    itineraryDraft.stops,
    itineraryPlan,
    items,
    currentMultiWaypointState,
    startTime,
    availableDurationHours,
    coupleBudget,
    planDate,
    transportationMode,
    datePreferences,
    planningNotes
  ]);

  const handleAcceptRecommendation = useCallback((rec: RefinementRecommendation) => {
    let appliedSuccessfully = false;

    // Helper giải quyết hoặc tự động sinh candidate từ recommendation / supplemental POIs
    const resolveReplacementSelectionCandidate = (): RoutePoiSelectionCandidate | null => {
      // 1. Tìm trong base items (50 corridor candidates) trước để ưu tiên canonical identity có sẵn
      const baseMatch = items.find((item) =>
        Boolean(
          (rec.replacement_poi_id && item.candidate.poi_id === rec.replacement_poi_id)
          || item.selectionId === rec.replacement_poi_id
          || (rec.replacement_poi_name && item.candidate.name?.trim().toLowerCase() === rec.replacement_poi_name.trim().toLowerCase())
        )
      );
      if (baseMatch?.selectionId) {
        return { selectionId: baseMatch.selectionId, candidate: baseMatch.candidate };
      }

      // 2. Tìm trong extraAiCandidates đã đăng ký
      const extraMatch = extraAiCandidates.find((c) =>
        (rec.replacement_poi_id && c.candidate.poi_id === rec.replacement_poi_id)
        || c.selectionId === rec.replacement_poi_id
        || (rec.replacement_poi_name && c.candidate.name?.trim().toLowerCase() === rec.replacement_poi_name.trim().toLowerCase())
      );
      if (extraMatch) return extraMatch;

      // 3. Lấy từ rec.replacement_poi hoặc aiRefinementResult.candidate_pois
      const refPoi = rec.replacement_poi
        || aiRefinementResult?.candidate_pois?.find((cp) =>
          (rec.replacement_poi_id && cp.poi_id === rec.replacement_poi_id)
          || (rec.replacement_poi_name && cp.name.trim().toLowerCase() === rec.replacement_poi_name.trim().toLowerCase())
        );

      if (refPoi) {
        const routeCand = refinementPoiToRouteCandidate(refPoi);
        const [generatedSelectionId] = createRoutePoiCandidateSelectionIds([routeCand]);
        if (generatedSelectionId) {
          return {
            selectionId: generatedSelectionId,
            candidate: routeCand
          };
        }
      }
      return null;
    };

    if (rec.type === 'add_stop') {
      const match = resolveReplacementSelectionCandidate();
      if (match?.selectionId) {
        const targetSelectionId = match.selectionId;
        const targetPoiId = match.candidate.poi_id;

        // Idempotency: Kiểm tra nếu điểm này đã có trong lịch trình thì không thêm trùng
        const alreadyInItinerary = itineraryDraft.stops.some((s) =>
          s.stopType === 'poi' && (
            s.selectionId === targetSelectionId
            || (targetPoiId && (s.id === targetPoiId || s.selectionId.includes(targetPoiId)))
          )
        );
        if (alreadyInItinerary) {
          setAppliedRecIds((prev) => new Set([...prev, rec.id]));
          return;
        }

        // Đăng ký vào extraAiCandidates nếu chưa có trong base discovery
        const isBase = items.some((i) => i.selectionId === targetSelectionId);
        if (!isBase) {
          setExtraAiCandidates((prev) => {
            if (prev.some((p) => p.selectionId === targetSelectionId || (targetPoiId && p.candidate.poi_id === targetPoiId))) {
              return prev;
            }
            return [...prev, match];
          });
        }

        // Cập nhật nguyên tử vào selectionState
        setSelectionState((current) => {
          const nextCandidates = current.candidates.some((c) => c.selectionId === targetSelectionId)
            ? current.candidates
            : [...current.candidates, match];

          if (current.selectedIds.includes(targetSelectionId)) {
            return { ...current, candidates: nextCandidates };
          }

          const nextSelectedIds = [...current.selectedIds, targetSelectionId];
          const uniqueSelectedIds = Array.from(new Set(nextSelectedIds));

          return {
            candidates: nextCandidates,
            selectedIds: orderingMode === 'auto'
              ? optimizeSelectedIds(uniqueSelectedIds)
              : uniqueSelectedIds
          };
        });
        appliedSuccessfully = true;
      }
    } else if (rec.type === 'remove_stop') {
      let stopToRemove = itineraryDraft.stops.find((s) => s.id === rec.target_stop_id);
      if (!stopToRemove && rec.target_stop_name) {
        stopToRemove = itineraryDraft.stops.find(
          (s) => s.name.trim().toLowerCase() === rec.target_stop_name?.trim().toLowerCase()
        );
      }
      if (!stopToRemove && rec.target_stop_id) {
        stopToRemove = itineraryDraft.stops.find(
          (s) => s.stopType === 'poi' && (s.selectionId.includes(rec.target_stop_id!) || s.id === rec.target_stop_id)
        );
      }
      if (!stopToRemove) {
        // Fallback: chọn điểm POI đầu tiên có thể gỡ bỏ
        stopToRemove = itineraryDraft.stops.find((s) => s.stopType === 'poi');
      }

      if (stopToRemove && stopToRemove.stopType === 'poi' && stopToRemove.selectionId) {
        handleRemoveSelected(stopToRemove.selectionId);
        appliedSuccessfully = true;
      }
    } else if (rec.type === 'replace_stop') {
      let oldStop = itineraryDraft.stops.find((s) => s.id === rec.target_stop_id);
      if (!oldStop && rec.target_stop_name) {
        oldStop = itineraryDraft.stops.find(
          (s) => s.name.trim().toLowerCase() === rec.target_stop_name?.trim().toLowerCase()
        );
      }
      if (!oldStop && rec.target_stop_id) {
        oldStop = itineraryDraft.stops.find(
          (s) => s.stopType === 'poi' && (s.selectionId.includes(rec.target_stop_id!) || s.id === rec.target_stop_id)
        );
      }
      if (!oldStop) {
        oldStop = itineraryDraft.stops.find((s) => s.stopType === 'poi');
      }

      const replacementMatch = resolveReplacementSelectionCandidate();

      if (oldStop && oldStop.stopType === 'poi' && oldStop.selectionId && replacementMatch?.selectionId) {
        const targetSelectionId = replacementMatch.selectionId;
        const targetPoiId = replacementMatch.candidate.poi_id;
        const oldStopSelId = oldStop.selectionId;

        // Đăng ký vào extraAiCandidates nếu chưa có trong base
        const isBase = items.some((i) => i.selectionId === targetSelectionId);
        if (!isBase) {
          setExtraAiCandidates((prev) => {
            if (prev.some((p) => p.selectionId === targetSelectionId || (targetPoiId && p.candidate.poi_id === targetPoiId))) {
              return prev;
            }
            return [...prev, replacementMatch];
          });
        }

        setSelectionState((current) => {
          const nextCandidates = current.candidates.some((c) => c.selectionId === targetSelectionId)
            ? current.candidates
            : [...current.candidates, replacementMatch];

          // Lọc bỏ oldStop và bất kỳ duplicate nào của targetSelectionId
          const remaining = current.selectedIds.filter((id) => id !== oldStopSelId && id !== targetSelectionId);
          const oldIndex = current.selectedIds.indexOf(oldStopSelId);
          if (oldIndex >= 0) {
            remaining.splice(oldIndex, 0, targetSelectionId);
          } else {
            remaining.push(targetSelectionId);
          }

          const uniqueSelectedIds = Array.from(new Set(remaining));

          return {
            candidates: nextCandidates,
            selectedIds: orderingMode === 'auto'
              ? optimizeSelectedIds(uniqueSelectedIds)
              : uniqueSelectedIds
          };
        });
        appliedSuccessfully = true;
      }
    } else if (rec.type === 'adjust_duration') {
      let targetStop = itineraryDraft.stops.find((s) => s.id === rec.target_stop_id);
      if (!targetStop && rec.target_stop_name) {
        targetStop = itineraryDraft.stops.find(
          (s) => s.name.trim().toLowerCase() === rec.target_stop_name?.trim().toLowerCase()
        );
      }
      if (!targetStop && itineraryDraft.stops.length > 0) {
        targetStop = itineraryDraft.stops.find((s) => s.stopType === 'poi');
      }
      if (targetStop && rec.proposed_duration_minutes) {
        handleSetVisitDuration(targetStop.id, rec.proposed_duration_minutes);
        appliedSuccessfully = true;
      }
    } else if (rec.type === 'reorder_stops') {
      handleOptimizeItinerary();
      appliedSuccessfully = true;
    }

    if (appliedSuccessfully) {
      setAppliedRecIds((prev) => new Set([...prev, rec.id]));
    }
  }, [
    itineraryDraft.stops,
    handleRemoveSelected,
    items,
    extraAiCandidates,
    selectionCandidates,
    aiRefinementResult,
    handleSetVisitDuration,
    handleOptimizeItinerary,
    optimizeSelectedIds,
    orderingMode,
  ]);

  const handleDismissRecommendation = useCallback((id: string) => {
    setDismissedRecIds((prev) => new Set([...prev, id]));
  }, []);

  return {
    cardRefs,
    items: allDisplayItems,
    mapItems,
    effectiveDiscovery,
    selectionState,
    selectedIds,
    orderingMode,
    selectedMarkerKeys,
    itineraryDraft,
    isDraftValid,
    currentMultiWaypointState,
    mapRoutePresentation,
    canCalculateMultiWaypointRoute,
    focusedRoutePoiMarkerKey,
    setFocusedRoutePoiMarkerKey,
    handleMarkerSelection,
    handleCardToggle,
    handleRemoveSelected,
    handleReorderSelectedStop,
    optimizationNotice,
    setOptimizationNotice,
    handleOptimizeItinerary,
    startTime,
    setStartTime,
    availableDurationHours,
    setAvailableDurationHours,
    coupleBudget,
    setCoupleBudget,
    customVisitDurations,
    handleSetVisitDuration,
    itineraryPlan,
    conflictAnalysis,
    dismissedConflictProposalIds,
    conflictProposalError,
    handleAcceptConflictProposal,
    handleRejectConflictProposal,
    googleMapsUrl,
    aiQuery,
    setAiQuery,
    isAiRefining,
    aiRefinementError,
    setAiRefinementError,
    aiRefinementResult,
    appliedRecIds,
    dismissedRecIds,
    handleAiRefineSubmit,
    handleAcceptRecommendation,
    handleDismissRecommendation
  };
}
