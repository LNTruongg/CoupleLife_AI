import type { RouteItineraryDraft, RouteItineraryPoiStop } from './routeItinerary.ts';
import {
  generateRouteItineraryPlan,
  isValidTimeString,
  minutesToTimeString,
  timeStringToMinutes,
  type CalculatePlanParams,
  type RouteItineraryPlan
} from './routeItineraryPlanning.ts';
import { optimizeIntermediateStops } from './routeItineraryOptimizer.ts';
import type { RoutePoiCandidate } from './routePoiTypes.ts';

export type ItineraryConflictType =
  | 'available_time'
  | 'opening_hours'
  | 'travel_uncertainty'
  | 'invalid_input';

export interface ItineraryConflict {
  id: string;
  type: ItineraryConflictType;
  severity: 'warning' | 'error';
  stopId?: string;
  selectionId?: string;
  excessMinutes?: number;
  message: string;
}

export type ItineraryProposalType =
  | 'change_start_time'
  | 'reduce_visit_duration'
  | 'remove_poi'
  | 'reorder_stops'
  | 'keep_current';

export interface ItineraryAdjustmentProposal {
  id: string;
  type: ItineraryProposalType;
  baseRevision: string;
  label: string;
  description: string;
  resolvesConflict: boolean;
  remainingConflictIds: string[];
  requiresReroute: boolean;
  change: {
    startTime?: string;
    selectionId?: string;
    visitDurationMinutes?: number;
    orderedSelectionIds?: string[];
  };
}

export interface ItineraryConflictAnalysis {
  conflicts: ItineraryConflict[];
  proposals: ItineraryAdjustmentProposal[];
}

export interface ConflictAnalysisInputs extends CalculatePlanParams {
  orderingMode: 'auto' | 'manual';
  revisionKey: string;
}

function draftWithPoiOrder(draft: RouteItineraryDraft, orderedSelectionIds: readonly string[]): RouteItineraryDraft {
  const bySelectionId = new Map(
    draft.stops
      .filter((stop): stop is RouteItineraryPoiStop => stop.stopType === 'poi')
      .map((stop) => [stop.selectionId, stop] as const)
  );
  const origin = draft.stops.find((stop) => stop.stopType === 'origin');
  const destination = draft.stops.find((stop) => stop.stopType === 'destination');
  if (!origin || !destination || orderedSelectionIds.some((id) => !bySelectionId.has(id))) return draft;

  const poiStops = orderedSelectionIds.map((selectionId, index) => ({
    ...bySelectionId.get(selectionId)!,
    selectionOrder: index + 1,
    itineraryOrder: index + 2
  }));
  return {
    ...draft,
    stops: [
      { ...origin, itineraryOrder: 1 },
      ...poiStops,
      { ...destination, itineraryOrder: poiStops.length + 2 }
    ],
    selectedPoiCount: poiStops.length
  };
}

function planWith(inputs: ConflictAnalysisInputs, overrides: Partial<CalculatePlanParams>): RouteItineraryPlan {
  return generateRouteItineraryPlan({
    ...inputs,
    ...overrides
  });
}

export function analyzeItineraryConflicts(
  plan: RouteItineraryPlan,
  draft: RouteItineraryDraft
): ItineraryConflict[] {
  const conflicts: ItineraryConflict[] = [];
  const add = (conflict: ItineraryConflict) => {
    if (!conflicts.some((existing) => existing.id === conflict.id)) conflicts.push(conflict);
  };

  if (draft.validation.status !== 'valid' || !isValidTimeString(plan.summary.startTime)) {
    add({
      id: 'invalid-input:schedule',
      type: 'invalid_input',
      severity: 'error',
      message: 'Lịch trình chưa đủ dữ liệu hợp lệ để phân tích điều chỉnh.'
    });
    return conflicts;
  }

  if (plan.summary.timeConstraintStatus === 'exceeded') {
    add({
      id: 'available-time:total',
      type: 'available_time',
      severity: 'error',
      excessMinutes: Math.abs(plan.summary.timeDifferenceMinutes),
      message: `Lịch trình vượt thời gian cho phép ${Math.abs(plan.summary.timeDifferenceMinutes)} phút.`
    });
  }

  plan.stops.forEach((stop) => {
    if (stop.openingHoursStatus === 'verified_closed') {
      add({
        id: `opening-hours:${stop.stopId}`,
        type: 'opening_hours',
        severity: 'error',
        stopId: stop.stopId,
        selectionId: stop.selectionId ?? undefined,
        message: `${stop.stopName} nằm ngoài giờ mở cửa đã xác minh.`
      });
    }
    if (stop.stopType !== 'origin' && stop.travelDurationSource === 'approximate') {
      add({
        id: `travel-uncertainty:${stop.stopId}`,
        type: 'travel_uncertainty',
        severity: 'warning',
        stopId: stop.stopId,
        message: `Thời gian di chuyển đến ${stop.stopName} đang là ước tính.`
      });
    }
  });

  return conflicts;
}

function remainingConflictIds(plan: RouteItineraryPlan, draft: RouteItineraryDraft): string[] {
  return analyzeItineraryConflicts(plan, draft).map((conflict) => conflict.id);
}

export function generateItineraryAdjustmentProposals(
  inputs: ConflictAnalysisInputs,
  currentPlan: RouteItineraryPlan
): ItineraryAdjustmentProposal[] {
  const conflicts = analyzeItineraryConflicts(currentPlan, inputs.draft);
  const proposals: ItineraryAdjustmentProposal[] = [];
  const addProposal = (
    proposal: Omit<ItineraryAdjustmentProposal, 'remainingConflictIds' | 'resolvesConflict'>,
    plan: RouteItineraryPlan,
    draft = inputs.draft
  ) => {
    const remaining = remainingConflictIds(plan, draft);
    proposals.push({
      ...proposal,
      remainingConflictIds: remaining,
      resolvesConflict: conflicts.length > 0 && remaining.length === 0
    });
  };

  const timeConflict = conflicts.find((conflict) => conflict.type === 'available_time');
  if (timeConflict?.excessMinutes) {
    for (const stop of currentPlan.stops) {
      if (stop.stopType !== 'poi' || stop.visitDurationMinutes <= 15 || !stop.selectionId) continue;
      const proposedDuration = Math.max(15, stop.visitDurationMinutes - timeConflict.excessMinutes);
      const customVisitDurations = {
        ...inputs.customVisitDurations,
        [stop.selectionId]: proposedDuration
      };
      const proposalPlan = planWith(inputs, { customVisitDurations });
      addProposal({
        id: `reduce-duration:${stop.selectionId}:${proposedDuration}`,
        type: 'reduce_visit_duration',
        baseRevision: inputs.revisionKey,
        label: 'Rút ngắn thời gian tham quan',
        description: `${stop.stopName}: ${stop.visitDurationMinutes} → ${proposedDuration} phút.`,
        requiresReroute: false,
        change: { selectionId: stop.selectionId, visitDurationMinutes: proposedDuration }
      }, proposalPlan);
      break;
    }

    for (const stop of currentPlan.stops) {
      if (stop.stopType !== 'poi' || !stop.selectionId) continue;
      const remainingIds = currentPlan.stops
        .filter((item) => item.stopType === 'poi' && item.selectionId !== stop.selectionId)
        .map((item) => item.selectionId);
      const proposalDraft = draftWithPoiOrder(
        inputs.draft,
        remainingIds.filter((id): id is string => Boolean(id))
      );
      const proposalPlan = planWith(inputs, {
        draft: proposalDraft,
        multiWaypointState: { status: 'idle' }
      });
      addProposal({
        id: `remove-poi:${stop.selectionId}`,
        type: 'remove_poi',
        baseRevision: inputs.revisionKey,
        label: 'Bỏ một điểm dừng',
        description: `Bỏ ${stop.stopName} để giảm thời gian tham quan và di chuyển.`,
        requiresReroute: true,
        change: { selectionId: stop.selectionId }
      }, proposalPlan, proposalDraft);
    }
  }

  const openingConflict = conflicts.find((conflict) => conflict.type === 'opening_hours');
  if (openingConflict && isValidTimeString(inputs.startTime)) {
    const currentStart = timeStringToMinutes(inputs.startTime);
    for (const offset of [-60, 60, 120, 180]) {
      const proposedStartTime = minutesToTimeString(currentStart + offset);
      const proposalPlan = planWith(inputs, { startTime: proposedStartTime });
      if (!remainingConflictIds(proposalPlan, inputs.draft).includes(openingConflict.id)) {
        addProposal({
          id: `start-time:${proposedStartTime}`,
          type: 'change_start_time',
          baseRevision: inputs.revisionKey,
          label: 'Đổi giờ bắt đầu',
          description: `Đổi giờ bắt đầu từ ${inputs.startTime} sang ${proposedStartTime}.`,
          requiresReroute: false,
          change: { startTime: proposedStartTime }
        }, proposalPlan);
        break;
      }
    }
  }

  if (inputs.orderingMode === 'manual') {
    const selectedIds = inputs.draft.stops
      .filter((stop): stop is RouteItineraryPoiStop => stop.stopType === 'poi')
      .map((stop) => stop.selectionId);
    const candidates = selectedIds
      .map((selectionId) => {
        const candidate = inputs.candidatesById.get(selectionId);
        return candidate ? { selectionId, candidate } : null;
      })
      .filter((candidate): candidate is { selectionId: string; candidate: RoutePoiCandidate } => Boolean(candidate));
    const optimizedIds = optimizeIntermediateStops(
      selectedIds,
      candidates,
      inputs.fallbackRoute.origin,
      inputs.fallbackRoute.destination
    ).optimizedIds;
    if (optimizedIds.join('|') !== selectedIds.join('|')) {
      const proposalDraft = draftWithPoiOrder(inputs.draft, optimizedIds);
      const proposalPlan = planWith(inputs, {
        draft: proposalDraft,
        multiWaypointState: { status: 'idle' }
      });
      addProposal({
        id: `reorder:${optimizedIds.join(',')}`,
        type: 'reorder_stops',
        baseRevision: inputs.revisionKey,
        label: 'Tối ưu lại thứ tự',
        description: 'Đề xuất thứ tự thuận đường hơn; cần xác nhận để thay đổi thứ tự thủ công hiện tại.',
        requiresReroute: true,
        change: { orderedSelectionIds: optimizedIds }
      }, proposalPlan, proposalDraft);
    }
  }

  proposals.push({
    id: 'keep-current',
    type: 'keep_current',
    baseRevision: inputs.revisionKey,
    label: 'Giữ lịch trình hiện tại',
    description: 'Không thay đổi các điểm dừng hoặc thời gian hiện tại.',
    resolvesConflict: false,
    remainingConflictIds: conflicts.map((conflict) => conflict.id),
    requiresReroute: false,
    change: {}
  });
  return proposals;
}

export function analyzeAndProposeItineraryAdjustments(
  inputs: ConflictAnalysisInputs
): ItineraryConflictAnalysis {
  const plan = generateRouteItineraryPlan(inputs);
  const conflicts = analyzeItineraryConflicts(plan, inputs.draft);
  return {
    conflicts,
    proposals: generateItineraryAdjustmentProposals(inputs, plan)
  };
}
