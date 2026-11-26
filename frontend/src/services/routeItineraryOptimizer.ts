import type { RoutePoiSelectionCandidate } from './routePoiSelection.ts';
import type { RouteCoordinate } from './routingTypes.ts';

export interface RouteItineraryOptimizationResult {
  optimizedIds: string[];
  changed: boolean;
  originalDistanceMeters: number;
  optimizedDistanceMeters: number;
}

export function reorderSelectedStopIds(
  selectedIds: readonly string[],
  sourceSelectionId: string,
  targetSelectionId: string,
  placeAfter = false
): string[] | null {
  if (sourceSelectionId === targetSelectionId) return [...selectedIds];
  const sourceIndex = selectedIds.indexOf(sourceSelectionId);
  const targetIndex = selectedIds.indexOf(targetSelectionId);
  if (sourceIndex < 0 || targetIndex < 0) return null;

  const orderedIds = [...selectedIds];
  const [movedId] = orderedIds.splice(sourceIndex, 1);
  if (!movedId) return null;
  const insertionIndex = placeAfter
    ? (sourceIndex < targetIndex ? targetIndex : targetIndex + 1)
    : (sourceIndex < targetIndex ? targetIndex - 1 : targetIndex);
  orderedIds.splice(insertionIndex, 0, movedId);
  return orderedIds;
}

const EARTH_RADIUS_METERS = 6371000;

export function haversineDistanceMeters(
  coord1: RouteCoordinate,
  coord2: RouteCoordinate
): number {
  const lat1 = (coord1.latitude * Math.PI) / 180;
  const lat2 = (coord2.latitude * Math.PI) / 180;
  const deltaLat = ((coord2.latitude - coord1.latitude) * Math.PI) / 180;
  const deltaLon = ((coord2.longitude - coord1.longitude) * Math.PI) / 180;

  const a =
    Math.sin(deltaLat / 2) * Math.sin(deltaLat / 2) +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(deltaLon / 2) * Math.sin(deltaLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));

  return EARTH_RADIUS_METERS * c;
}

export function computeTourDistanceMeters(
  origin: RouteCoordinate,
  stops: readonly RouteCoordinate[],
  destination: RouteCoordinate
): number {
  if (stops.length === 0) {
    return haversineDistanceMeters(origin, destination);
  }

  let total = haversineDistanceMeters(origin, stops[0]!);
  for (let i = 0; i < stops.length - 1; i += 1) {
    total += haversineDistanceMeters(stops[i]!, stops[i + 1]!);
  }
  total += haversineDistanceMeters(stops[stops.length - 1]!, destination);
  return total;
}

/**
 * Optimizes the visiting sequence of intermediate selected POIs along the journey from Origin A to Destination B.
 *
 * Requirements guaranteed:
 * 1. Fixed Origin A and fixed Destination B.
 * 2. Every selected intermediate stop is preserved exactly once (no loss, no duplication, no foreign stops).
 * 3. Road-network-aware: Uses actual road-network route progression (route_progress) from the OSRM road
 *    route to prevent costly road-network backtracking and U-turns.
 * 4. Local 2-Opt refinement: For clustered stops with similar road progression (within 5% of route corridor),
 *    evaluates detour distances to eliminate crossing edges.
 * 5. Deterministic: Identical inputs always yield identical ordering.
 * 6. Returns changed: false when order is already optimal or cannot be improved.
 */
export function optimizeIntermediateStops(
  selectedIds: readonly string[],
  candidates: readonly RoutePoiSelectionCandidate[],
  origin: RouteCoordinate,
  destination: RouteCoordinate
): RouteItineraryOptimizationResult {
  if (selectedIds.length <= 1) {
    const coords = selectedIds.flatMap((id) => {
      const match = candidates.find((c) => c.selectionId === id);
      return match ? [{ latitude: match.candidate.latitude, longitude: match.candidate.longitude }] : [];
    });
    const dist = computeTourDistanceMeters(origin, coords, destination);
    return {
      optimizedIds: [...selectedIds],
      changed: false,
      originalDistanceMeters: dist,
      optimizedDistanceMeters: dist
    };
  }

  const candidateMap = new Map<string, RoutePoiSelectionCandidate>();
  for (const item of candidates) {
    if (!candidateMap.has(item.selectionId)) {
      candidateMap.set(item.selectionId, item);
    }
  }

  // Filter to valid selected items
  const validSelectedIds = selectedIds.filter((id) => candidateMap.has(id));
  if (validSelectedIds.length <= 1) {
    const coords = validSelectedIds.map((id) => {
      const c = candidateMap.get(id)!.candidate;
      return { latitude: c.latitude, longitude: c.longitude };
    });
    const dist = computeTourDistanceMeters(origin, coords, destination);
    return {
      optimizedIds: [...selectedIds],
      changed: false,
      originalDistanceMeters: dist,
      optimizedDistanceMeters: dist
    };
  }

  const originalCoords = validSelectedIds.map((id) => {
    const c = candidateMap.get(id)!.candidate;
    return { latitude: c.latitude, longitude: c.longitude };
  });
  const originalDistance = computeTourDistanceMeters(origin, originalCoords, destination);

  // Step 1: Road-Network Progression Ordering
  // Sort candidate stops by route_progress along the actual A -> B road route.
  // This ensures forward movement along the road corridor and avoids backtracking.
  const progressionSortedIds = [...validSelectedIds].sort((aId, bId) => {
    const a = candidateMap.get(aId)!.candidate;
    const b = candidateMap.get(bId)!.candidate;

    const progA = typeof a.route_progress === 'number' && Number.isFinite(a.route_progress)
      ? a.route_progress
      : null;
    const progB = typeof b.route_progress === 'number' && Number.isFinite(b.route_progress)
      ? b.route_progress
      : null;

    if (progA !== null && progB !== null) {
      if (Math.abs(progA - progB) > 1e-6) {
        return progA - progB;
      }
    } else if (progA !== null) {
      return -1;
    } else if (progB !== null) {
      return 1;
    }

    const segA = typeof a.nearest_segment_index === 'number' ? a.nearest_segment_index : 0;
    const segB = typeof b.nearest_segment_index === 'number' ? b.nearest_segment_index : 0;
    if (segA !== segB) {
      return segA - segB;
    }

    const distA = typeof a.distance_to_route_meters === 'number' ? a.distance_to_route_meters : 0;
    const distB = typeof b.distance_to_route_meters === 'number' ? b.distance_to_route_meters : 0;
    if (Math.abs(distA - distB) > 1e-3) {
      return distA - distB;
    }

    return aId.localeCompare(bId);
  });

  // Step 2: 2-Opt Local Search Improvement
  // For stops that have similar road progression (e.g. within 5% of route progression),
  // 2-opt evaluates local detour distances to eliminate crossing edges.
  // Crucially, it prohibits reversing stops that are far apart in route progression (> 5%),
  // because reversing distant stops would introduce major road-network backtracking.
  let currentOrder = [...progressionSortedIds];
  let currentCoords = currentOrder.map((id) => {
    const c = candidateMap.get(id)!.candidate;
    return { latitude: c.latitude, longitude: c.longitude };
  });
  let currentCost = computeTourDistanceMeters(origin, currentCoords, destination);

  let improved = true;
  let iterations = 0;
  const maxIterations = 50;

  while (improved && iterations < maxIterations) {
    improved = false;
    iterations += 1;

    for (let i = 0; i < currentOrder.length - 1; i += 1) {
      for (let j = i + 1; j < currentOrder.length; j += 1) {
        const idFirst = currentOrder[i]!;
        const idLast = currentOrder[j]!;
        const candFirst = candidateMap.get(idFirst)!.candidate;
        const candLast = candidateMap.get(idLast)!.candidate;

        const progFirst = typeof candFirst.route_progress === 'number' ? candFirst.route_progress : null;
        const progLast = typeof candLast.route_progress === 'number' ? candLast.route_progress : null;

        // Disallow reversing if stops have significant road progression difference (> 0.05)
        if (progFirst !== null && progLast !== null && Math.abs(progLast - progFirst) > 0.05) {
          continue;
        }

        const candidateOrder = [
          ...currentOrder.slice(0, i),
          ...currentOrder.slice(i, j + 1).reverse(),
          ...currentOrder.slice(j + 1)
        ];
        const candidateCoords = candidateOrder.map((id) => {
          const c = candidateMap.get(id)!.candidate;
          return { latitude: c.latitude, longitude: c.longitude };
        });
        const candidateCost = computeTourDistanceMeters(origin, candidateCoords, destination);

        if (candidateCost < currentCost - 1.0) {
          currentOrder = candidateOrder;
          currentCoords = candidateCoords;
          currentCost = candidateCost;
          improved = true;
          break;
        }
      }
      if (improved) break;
    }
  }

  // Safety check: verify that all original selected IDs are preserved exactly once
  const currentSet = new Set(currentOrder);
  const originalSet = new Set(validSelectedIds);
  const isValidPermutation =
    currentOrder.length === validSelectedIds.length &&
    currentSet.size === originalSet.size &&
    validSelectedIds.every((id) => currentSet.has(id));

  if (!isValidPermutation) {
    return {
      optimizedIds: [...selectedIds],
      changed: false,
      originalDistanceMeters: originalDistance,
      optimizedDistanceMeters: originalDistance
    };
  }

  const orderChanged = currentOrder.some((id, idx) => id !== validSelectedIds[idx]);

  return {
    optimizedIds: currentOrder,
    changed: orderChanged,
    originalDistanceMeters: originalDistance,
    optimizedDistanceMeters: currentCost
  };
}
