import type { RoutePoiCandidate } from './routePoiTypes.ts';
import type { RouteItineraryDraft, RouteItineraryStop } from './routeItinerary.ts';
import type { MultiWaypointRoutingState } from './multiWaypointRoutingLifecycle.ts';
import type { RoutingResult } from './routingTypes.ts';

export interface ParsedOpeningShift {
  openMinutes: number;
  closeMinutes: number;
}

export interface StopScheduleItem {
  stopId: string;
  stopName: string;
  stopType: 'origin' | 'poi' | 'destination';
  selectionId: string | null;
  // Timing
  arrivalTime: string | null;        // "HH:MM", null for origin
  departureTime: string;             // "HH:MM"
  arrivalMinutes: number | null;
  departureMinutes: number;
  travelDurationMinutes: number;     // travel from previous stop
  travelDistanceMeters: number;      // travel from previous stop
  travelDurationSource: 'routed' | 'approximate';
  visitDurationMinutes: number;      // duration at stop (0 for origin/dest)
  isVisitDurationCustom: boolean;
  // Opening hours
  openingHoursRaw: string | null;
  openingHoursStatus: 'verified_open' | 'verified_closed' | 'unverified';
  openingHoursWarning: string | null;
  // Budget
  estimatedCostVnd: number | null;
  priceStatus: 'known_range' | 'known_exact' | 'unknown';
  priceDescription: string;
}

export interface RouteItineraryPlanSummary {
  startTime: string;
  endTime: string;
  totalTravelMinutes: number;
  totalVisitMinutes: number;
  totalDurationMinutes: number;
  availableDurationMinutes: number | null;
  timeConstraintStatus: 'within_limit' | 'exceeded' | 'unconstrained';
  timeDifferenceMinutes: number;

  partySize: number;
  configuredBudgetVnd: number | null;
  totalEstimatedCostVnd: number;
  knownCostStopCount: number;
  unknownCostStopCount: number;
  budgetStatus: 'within_budget' | 'exceeded' | 'unconstrained';
  budgetDifferenceVnd: number;

  warnings: string[];
}

export interface RouteItineraryPlan {
  stops: StopScheduleItem[];
  summary: RouteItineraryPlanSummary;
}

export function getDefaultVisitDurationMinutes(category: string | null | undefined): number {
  if (!category) return 45;
  const normalized = category.toLowerCase().trim();
  if (
    normalized.includes('cafe') ||
    normalized.includes('cà phê') ||
    normalized.includes('coffee') ||
    normalized.includes('trà sữa')
  ) {
    return 45;
  }
  if (
    normalized.includes('nhà hàng') ||
    normalized.includes('restaurant') ||
    normalized.includes('ăn uống') ||
    normalized.includes('ẩm thực') ||
    normalized.includes('quán ăn') ||
    normalized.includes('bar') ||
    normalized.includes('pub')
  ) {
    return 75;
  }
  if (
    normalized.includes('bảo tàng') ||
    normalized.includes('museum') ||
    normalized.includes('triển lãm') ||
    normalized.includes('gallery')
  ) {
    return 90;
  }
  if (
    normalized.includes('công viên') ||
    normalized.includes('park') ||
    normalized.includes('quảng trường') ||
    normalized.includes('phố đi bộ')
  ) {
    return 45;
  }
  if (
    normalized.includes('mua sắm') ||
    normalized.includes('shopping') ||
    normalized.includes('chợ') ||
    normalized.includes('mall') ||
    normalized.includes('trung tâm thương mại')
  ) {
    return 60;
  }
  if (
    normalized.includes('giải trí') ||
    normalized.includes('rạp chiếu phim') ||
    normalized.includes('cinema') ||
    normalized.includes('vui chơi') ||
    normalized.includes('karaoke')
  ) {
    return 90;
  }
  if (
    normalized.includes('di tích') ||
    normalized.includes('chùa') ||
    normalized.includes('nhà thờ') ||
    normalized.includes('tham quan') ||
    normalized.includes('attraction')
  ) {
    return 60;
  }
  return 45;
}

export function timeStringToMinutes(timeStr: string): number {
  const parts = timeStr.trim().split(':');
  if (parts.length < 2) return 18 * 60;
  const h = parseInt(parts[0]!, 10);
  const m = parseInt(parts[1]!, 10);
  if (isNaN(h) || isNaN(m)) return 18 * 60;
  return ((h % 24) * 60 + (m % 60));
}

export function isValidTimeString(timeStr: string): boolean {
  if (!/^\d{2}:\d{2}$/.test(timeStr.trim())) return false;
  const [hours, minutes] = timeStr.split(':').map(Number);
  return Number.isInteger(hours) && Number.isInteger(minutes)
    && hours >= 0 && hours <= 23 && minutes >= 0 && minutes <= 59;
}

export function minutesToTimeString(minutes: number): string {
  const normalized = ((minutes % (24 * 60)) + 24 * 60) % (24 * 60);
  const h = Math.floor(normalized / 60);
  const m = normalized % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function formatDurationHoursMinutes(minutes: number): string {
  if (minutes < 60) {
    return `${minutes} phút`;
  }
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m > 0 ? `${h}h ${m}m` : `${h} giờ`;
}

export function parseOpeningHours(raw: string | null | undefined): ParsedOpeningShift[] {
  if (!raw || typeof raw !== 'string' || !raw.trim()) return [];
  const shifts: ParsedOpeningShift[] = [];
  const parts = raw.split(/[|,;]/);
  const timePattern = /^\s*(\d{1,2}):(\d{2})\s*[-–—]\s*(\d{1,2}):(\d{2})\s*$/;

  for (const part of parts) {
    const match = part.match(timePattern);
    if (match) {
      const h1 = parseInt(match[1]!, 10);
      const m1 = parseInt(match[2]!, 10);
      const h2 = parseInt(match[3]!, 10);
      const m2 = parseInt(match[4]!, 10);
      if (h1 >= 0 && h1 < 24 && m1 >= 0 && m1 < 60 && h2 >= 0 && h2 <= 24 && m2 >= 0 && m2 < 60) {
        const openM = h1 * 60 + m1;
        let closeM = h2 * 60 + m2;
        if (closeM <= openM) {
          closeM += 24 * 60; // passes midnight
        }
        shifts.push({ openMinutes: openM, closeMinutes: closeM });
      }
    }
  }
  return shifts;
}

export function checkOpeningHoursStatus(
  rawOpeningHours: string | null | undefined,
  arrivalMinutes: number,
  visitDurationMinutes: number
): {
  status: 'verified_open' | 'verified_closed' | 'unverified';
  warning: string | null;
} {
  const shifts = parseOpeningHours(rawOpeningHours);
  if (shifts.length === 0) {
    return {
      status: 'unverified',
      warning: rawOpeningHours?.trim()
        ? `Giờ mở cửa chưa xác minh: "${rawOpeningHours.trim()}"`
        : 'Chưa có thông tin giờ mở cửa xác minh'
    };
  }

  const normalizedArrival = ((arrivalMinutes % (24 * 60)) + 24 * 60) % (24 * 60);
  const endVisit = normalizedArrival + visitDurationMinutes;

  const isOpen = shifts.some((shift) => {
    if (normalizedArrival >= shift.openMinutes && endVisit <= shift.closeMinutes) {
      return true;
    }
    // Cross-midnight shift handling
    if (normalizedArrival + 24 * 60 >= shift.openMinutes && endVisit + 24 * 60 <= shift.closeMinutes) {
      return true;
    }
    return false;
  });

  if (isOpen) {
    return {
      status: 'verified_open',
      warning: null
    };
  }

  return {
    status: 'verified_closed',
    warning: `Có thể đóng cửa khi bạn đến (Giờ mở cửa: ${rawOpeningHours?.trim()})`
  };
}

export function calculateCandidateCostVnd(
  candidate: RoutePoiCandidate,
  partySize = 2
): {
  estimatedCostVnd: number | null;
  status: 'known_range' | 'known_exact' | 'unknown';
  description: string;
} {
  const pMin =
    typeof candidate.price_min === 'number' && Number.isFinite(candidate.price_min) && candidate.price_min >= 0
      ? candidate.price_min
      : null;
  const pMax =
    typeof candidate.price_max === 'number' && Number.isFinite(candidate.price_max) && candidate.price_max >= 0
      ? candidate.price_max
      : null;
  const pMid =
    typeof candidate.price_mid === 'number' && Number.isFinite(candidate.price_mid) && candidate.price_mid >= 0
      ? candidate.price_mid
      : null;

  if (pMid !== null) {
    const total = pMid * partySize;
    return {
      estimatedCostVnd: total,
      status: 'known_exact',
      description: `~${total.toLocaleString('vi-VN')} đ (${pMid.toLocaleString('vi-VN')} đ/người × ${partySize})`
    };
  }

  if (pMin !== null && pMax !== null && pMax >= pMin) {
    if (pMin === pMax) {
      const total = pMin * partySize;
      return {
        estimatedCostVnd: total,
        status: 'known_exact',
        description: `${total.toLocaleString('vi-VN')} đ (${pMin.toLocaleString('vi-VN')} đ/người × ${partySize})`
      };
    }
    const avgPerPerson = Math.round((pMin + pMax) / 2);
    const total = avgPerPerson * partySize;
    return {
      estimatedCostVnd: total,
      status: 'known_range',
      description: `~${total.toLocaleString('vi-VN')} đ (${pMin.toLocaleString('vi-VN')}–${pMax.toLocaleString('vi-VN')} đ/người)`
    };
  }

  if (pMin !== null) {
    const total = pMin * partySize;
    return {
      estimatedCostVnd: total,
      status: 'known_range',
      description: `Từ ${total.toLocaleString('vi-VN')} đ (tối thiểu ${pMin.toLocaleString('vi-VN')} đ/người)`
    };
  }

  if (pMax !== null) {
    const total = pMax * partySize;
    return {
      estimatedCostVnd: total,
      status: 'known_range',
      description: `Đến ${total.toLocaleString('vi-VN')} đ (tối đa ${pMax.toLocaleString('vi-VN')} đ/người)`
    };
  }

  return {
    estimatedCostVnd: null,
    status: 'unknown',
    description: 'Chưa có thông tin giá'
  };
}

export interface CalculatePlanParams {
  draft: RouteItineraryDraft;
  candidatesById: Map<string, RoutePoiCandidate>;
  multiWaypointState: MultiWaypointRoutingState;
  fallbackRoute: RoutingResult;
  startTime: string;                         // "18:00"
  availableDurationHours: number | null;     // e.g. 3 or null (full-day)
  configuredBudgetVnd: number | null;        // e.g. 800000
  partySize?: number;                        // default 2
  customVisitDurations?: Record<string, number>; // stopId or selectionId -> minutes
}

export function generateRouteItineraryPlan({
  draft,
  candidatesById,
  multiWaypointState,
  fallbackRoute,
  startTime,
  availableDurationHours,
  configuredBudgetVnd,
  partySize = 2,
  customVisitDurations = {}
}: CalculatePlanParams): RouteItineraryPlan {
  const startMinutes = timeStringToMinutes(startTime);
  const stops = draft.stops;

  // Resolve leg durations and distances
  // When multiWaypointState is success and matches draft length, use legs
  const isMultiWaypointSuccess =
    multiWaypointState.status === 'success' &&
    multiWaypointState.result.legs.length === stops.length - 1 &&
    multiWaypointState.result.legs.every((leg) =>
      Number.isFinite(leg.duration_seconds) && leg.duration_seconds >= 0
      && Number.isFinite(leg.distance_meters) && leg.distance_meters >= 0
    );

  let currentMinutes = startMinutes;
  let totalTravelMinutes = 0;
  let totalVisitMinutes = 0;
  let totalEstimatedCostVnd = 0;
  let knownCostStopCount = 0;
  let unknownCostStopCount = 0;
  const warnings: string[] = [];
  const availableMinutes = availableDurationHours !== null
    && Number.isFinite(availableDurationHours)
    && availableDurationHours > 0
    ? Math.round(availableDurationHours * 60)
    : null;
  const usesApproximateTravel = stops.length > 2 && !isMultiWaypointSuccess;

  if (!isValidTimeString(startTime)) {
    warnings.push('Giờ bắt đầu không hợp lệ; vui lòng chọn lại giờ khởi hành.');
  }
  if (availableDurationHours !== null && (!Number.isFinite(availableDurationHours) || availableDurationHours <= 0)) {
    warnings.push('Thời lượng khả dụng không hợp lệ; kế hoạch không thể xác minh giới hạn thời gian.');
  }
  if (stops.length > 2 && !isMultiWaypointSuccess) {
    warnings.push('Thời gian và khoảng cách từng chặng đang là ước tính vì chưa có kết quả định tuyến đa điểm xác thực.');
  }

  const scheduleStops: StopScheduleItem[] = [];

  for (let index = 0; index < stops.length; index += 1) {
    const stop = stops[index]!;
    const isOrigin = stop.stopType === 'origin';
    const isDestination = stop.stopType === 'destination';
    const isPoi = stop.stopType === 'poi';
    const selectionId = isPoi ? stop.selectionId : null;
    const candidate = selectionId ? candidatesById.get(selectionId) : undefined;

    // Travel from previous stop (for index > 0)
    let travelDurationSec = 0;
    let travelDistanceM = 0;
    if (index > 0) {
      if (isMultiWaypointSuccess) {
        const leg = multiWaypointState.result.legs[index - 1]!;
        travelDurationSec = leg.duration_seconds;
        travelDistanceM = leg.distance_meters;
      } else if (stops.length === 2 && fallbackRoute) {
        // Direct A -> B
        travelDurationSec = fallbackRoute.duration_seconds;
        travelDistanceM = fallbackRoute.distance_meters;
      } else {
        // Approximate fallback if multi-waypoint is loading or failed
        travelDurationSec = Math.round(fallbackRoute.duration_seconds / (stops.length - 1));
        travelDistanceM = Math.round(fallbackRoute.distance_meters / (stops.length - 1));
      }
    }

    const travelMinutes = Math.round(travelDurationSec / 60);
    totalTravelMinutes += travelMinutes;
    currentMinutes += travelMinutes;

    const arrivalTime = isOrigin ? null : minutesToTimeString(currentMinutes);
    const arrivalMinutes = isOrigin ? null : currentMinutes;

    // Visit duration
    let visitDurationMinutes = 0;
    let isVisitCustom = false;
    if (isPoi) {
      if (selectionId && customVisitDurations[selectionId] !== undefined) {
        visitDurationMinutes = customVisitDurations[selectionId]!;
        isVisitCustom = true;
      } else if (customVisitDurations[stop.id] !== undefined) {
        visitDurationMinutes = customVisitDurations[stop.id]!;
        isVisitCustom = true;
      } else {
        visitDurationMinutes = getDefaultVisitDurationMinutes(candidate?.category);
      }
      const customDuration = selectionId
        ? customVisitDurations[selectionId]
        : customVisitDurations[stop.id];
      if (
        customDuration !== undefined
        && (!Number.isFinite(customDuration) || !Number.isInteger(customDuration)
          || customDuration < 15 || customDuration > 240)
      ) {
        warnings.push(`${stop.name}: thời lượng tham quan không hợp lệ; đã dùng thời lượng mặc định.`);
        visitDurationMinutes = getDefaultVisitDurationMinutes(candidate?.category);
        isVisitCustom = false;
      }
    }
    totalVisitMinutes += visitDurationMinutes;
    currentMinutes += visitDurationMinutes;

    const departureTime = minutesToTimeString(currentMinutes);
    const departureMinutes = currentMinutes;

    // Opening hours check
    const rawOpeningHours = candidate?.opening_hours ?? null;
    const openingCheck = isPoi && arrivalMinutes !== null
      ? checkOpeningHoursStatus(rawOpeningHours, arrivalMinutes, visitDurationMinutes)
      : { status: 'unverified' as const, warning: null };

    if (openingCheck.warning && openingCheck.status === 'verified_closed') {
      warnings.push(`${stop.name}: ${openingCheck.warning}`);
    }

    // Budget check
    let costVnd: number | null = null;
    let priceStatus: 'known_range' | 'known_exact' | 'unknown' = 'unknown';
    let priceDesc = 'Không áp dụng';

    if (isPoi) {
      if (candidate) {
        const costCalc = calculateCandidateCostVnd(candidate, partySize);
        costVnd = costCalc.estimatedCostVnd;
        priceStatus = costCalc.status;
        priceDesc = costCalc.description;
        if (costVnd !== null) {
          totalEstimatedCostVnd += costVnd;
          knownCostStopCount += 1;
        } else {
          unknownCostStopCount += 1;
        }
      } else {
        priceDesc = 'Chưa có thông tin giá';
        unknownCostStopCount += 1;
      }
    }

    scheduleStops.push({
      stopId: stop.id,
      stopName: stop.name,
      stopType: stop.stopType,
      selectionId,
      arrivalTime,
      departureTime,
      arrivalMinutes,
      departureMinutes,
      travelDurationMinutes: travelMinutes,
      travelDistanceMeters: travelDistanceM,
      travelDurationSource: usesApproximateTravel ? 'approximate' : 'routed',
      visitDurationMinutes,
      isVisitDurationCustom: isVisitCustom,
      openingHoursRaw: rawOpeningHours,
      openingHoursStatus: openingCheck.status,
      openingHoursWarning: openingCheck.warning,
      estimatedCostVnd: costVnd,
      priceStatus,
      priceDescription: priceDesc
    });
  }

  const totalDurationMinutes = totalTravelMinutes + totalVisitMinutes;
  const endTime = minutesToTimeString(startMinutes + totalDurationMinutes);

  // Time constraint
  let timeConstraintStatus: 'within_limit' | 'exceeded' | 'unconstrained' = 'unconstrained';
  let timeDifferenceMinutes = 0;
  if (availableMinutes !== null) {
    timeDifferenceMinutes = availableMinutes - totalDurationMinutes;
    if (timeDifferenceMinutes < 0) {
      timeConstraintStatus = 'exceeded';
      warnings.push(
        `Hành trình dự kiến (${formatDurationHoursMinutes(totalDurationMinutes)}) vượt thời gian cho phép ${formatDurationHoursMinutes(Math.abs(timeDifferenceMinutes))}.`
      );
    } else {
      timeConstraintStatus = 'within_limit';
    }
  }

  // Budget constraint
  let budgetStatus: 'within_budget' | 'exceeded' | 'unconstrained' = 'unconstrained';
  let budgetDifferenceVnd = 0;
  if (configuredBudgetVnd !== null && configuredBudgetVnd > 0) {
    budgetDifferenceVnd = configuredBudgetVnd - totalEstimatedCostVnd;
    if (budgetDifferenceVnd < 0) {
      budgetStatus = 'exceeded';
      warnings.push(
        `Chi phí ước tính (${totalEstimatedCostVnd.toLocaleString('vi-VN')} đ) vượt ngân sách dự kiến ${Math.abs(budgetDifferenceVnd).toLocaleString('vi-VN')} đ.`
      );
    } else {
      budgetStatus = 'within_budget';
    }
  }

  if (unknownCostStopCount > 0) {
    warnings.push(
      `Có ${unknownCostStopCount} địa điểm chưa có thông tin giá; chi phí thực tế có thể cao hơn.`
    );
  }

  return {
    stops: scheduleStops,
    summary: {
      startTime,
      endTime,
      totalTravelMinutes,
      totalVisitMinutes,
      totalDurationMinutes,
      availableDurationMinutes: availableMinutes,
      timeConstraintStatus,
      timeDifferenceMinutes,
      partySize,
      configuredBudgetVnd,
      totalEstimatedCostVnd,
      knownCostStopCount,
      unknownCostStopCount,
      budgetStatus,
      budgetDifferenceVnd,
      warnings
    }
  };
}
