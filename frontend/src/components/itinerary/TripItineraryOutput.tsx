import React, { useState } from 'react';
import {
  AlertCircle,
  ArrowDown,
  ArrowRight,
  Bot,
  Calendar,
  Car,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Coffee,
  Coins,
  Heart,
  Loader2,
  MapPin,
  Navigation,
  PenLine,
  RefreshCw,
  Send,
  Sliders,
  Sparkles,
  Star,
  X
} from 'lucide-react';
import type { RouteItineraryDraft } from '../../services/routeItinerary.ts';
import { MAX_MULTI_WAYPOINTS } from '../../services/multiWaypointRoutingApi.ts';
import type { MultiWaypointRoutingState } from '../../services/multiWaypointRoutingLifecycle.ts';
import type { RouteItineraryPlan } from '../../services/routeItineraryPlanning.ts';
import { formatDurationHoursMinutes } from '../../services/routeItineraryPlanning.ts';
import type {
  ItineraryAdjustmentProposal,
  ItineraryConflictAnalysis
} from '../../services/routeItineraryConflicts.ts';
import type {
  ItineraryRefineResponse,
  RefinementRecommendation
} from '../../services/aiItineraryRefinementApi.ts';
import type { MapRoutePresentation } from './multiWaypointMapPresentation.ts';
import type { RoutePoiDisplayItem } from './routePoiPresentation.ts';
import type { RoutePoiDiscoveryState } from '../../services/routePoiLifecycle.ts';
import { RoutePoiCandidateList } from './RoutePoiCandidateList.tsx';
import { ItineraryMap } from './ItineraryMap.tsx';
import type { RoutingResult } from '../../services/routingTypes.ts';
import { resolveVenueIllustration } from '../../services/venueImageResolver.ts';

function formatRouteDistance(meters: number): string {
  if (meters >= 1000) {
    const km = (meters / 1000).toFixed(1).replace('.', ',');
    return `${km} km`;
  }
  return `${Math.round(meters)} m`;
}

function formatRouteDuration(seconds: number): string {
  const minutes = Math.round(seconds / 60);
  if (minutes >= 60) {
    const hours = Math.floor(minutes / 60);
    const remainingMins = minutes % 60;
    return remainingMins > 0 ? `${hours} giờ ${remainingMins} phút` : `${hours} giờ`;
  }
  return `${minutes} phút`;
}

function localizeCategory(category: string | null | undefined): string | null {
  if (!category) return null;
  const trimmed = category.trim();
  const lower = trimmed.toLowerCase();
  if (lower.includes('café') || lower.includes('cafe') || lower.includes('dessert') || lower.includes('tráng miệng')) {
    return 'Cà phê/Tráng miệng';
  }
  if (lower.includes('restaurant') || lower.includes('nhà hàng')) {
    return 'Nhà hàng';
  }
  if (lower.includes('quán ăn') || lower.includes('ẩm thực') || lower.includes('food')) {
    return 'Quán ăn';
  }
  return trimmed;
}

function getPoiCardColor(category: string | null | undefined, index: number): { bg: string; border: string } {
  if (!category) {
    const fallbackColors = [
      { bg: 'bg-[#FFF0D9]', border: 'border-[#FDE3B8]' },
      { bg: 'bg-[#FCE1E7]', border: 'border-[#F9CCD5]' },
      { bg: 'bg-[#F1E5F8]', border: 'border-[#E2CEF0]' },
      { bg: 'bg-[#DFF3F5]', border: 'border-[#C2E7EB]' }
    ];
    return fallbackColors[(index - 1) % fallbackColors.length];
  }
  const lower = category.toLowerCase();
  if (lower.includes('cà phê') || lower.includes('cafe') || lower.includes('tráng miệng') || lower.includes('dessert')) {
    return { bg: 'bg-[#FCE1E7]', border: 'border-[#F9CCD5]' };
  }
  if (lower.includes('nhà hàng') || lower.includes('restaurant')) {
    return { bg: 'bg-[#F1E5F8]', border: 'border-[#E2CEF0]' };
  }
  if (lower.includes('quán ăn') || lower.includes('food') || lower.includes('ẩm thực')) {
    return { bg: 'bg-[#FFF0D9]', border: 'border-[#FDE3B8]' };
  }
  return { bg: 'bg-[#DFF3F5]', border: 'border-[#C2E7EB]' };
}

export interface TripItineraryOutputProps {
  itineraryDraft: RouteItineraryDraft;
  isDraftValid: boolean;
  fallbackRoute: RoutingResult;
  currentMultiWaypointState: MultiWaypointRoutingState;
  mapRoutePresentation: MapRoutePresentation;
  itineraryPlan: RouteItineraryPlan;
  conflictAnalysis: ItineraryConflictAnalysis;
  dismissedConflictProposalIds: Set<string>;
  conflictProposalError: string | null;
  onAcceptConflictProposal: (proposal: ItineraryAdjustmentProposal) => void;
  onRejectConflictProposal: (proposalId: string) => void;
  googleMapsUrl?: string;
  items: RoutePoiDisplayItem[];
  mapItems: RoutePoiDisplayItem[];
  canCalculateMultiWaypointRoute: boolean;
  multiWaypointContextKey: string;
  onCalculateMultiWaypointRoute: (draft: RouteItineraryDraft, contextKey: string) => void;
  onOptimizeItinerary: () => void;
  optimizationNotice: string | null;
  onDismissOptimizationNotice: () => void;
  startTime: string;
  onStartTimeChange: (time: string) => void;
  availableDurationHours: number | null;
  onAvailableDurationHoursChange: (hours: number | null) => void;
  coupleBudget: number | null;
  onCoupleBudgetChange: (budget: number | null) => void;
  onSetVisitDuration: (id: string, minutes: number) => void;
  onRemoveStop: (selectionId: string, markerKey?: string) => void;
  orderingMode: 'auto' | 'manual';
  onReorderSelectedStop: (
    sourceSelectionId: string,
    targetSelectionId: string,
    placeAfter?: boolean
  ) => void;
  // AI Refinement
  aiQuery: string;
  onAiQueryChange: (query: string) => void;
  isAiRefining: boolean;
  aiRefinementError: string | null;
  onDismissAiRefinementError: () => void;
  aiRefinementResult: ItineraryRefineResponse | null;
  appliedRecIds: Set<string>;
  dismissedRecIds: Set<string>;
  onAiRefineSubmit: (queryToUse?: string) => void;
  onAcceptRecommendation: (rec: RefinementRecommendation) => void;
  onDismissRecommendation: (id: string) => void;
  // Map interaction
  focusedRoutePoiMarkerKey: string | null;
  onMarkerSelect: (selectionId: string) => void;
  selectedMarkerKeys: Set<string>;
  // Candidate POI discovery integration
  discoveryState: RoutePoiDiscoveryState;
  selectedCandidateIds: Set<string>;
  cardRefs: React.RefObject<Map<string, HTMLElement>>;
  onCardToggle: (selectionId: string, markerKey: string) => void;
  onFocusMarker: (markerKey: string) => void;
  onRetryDiscovery: () => void;
  onEditTripSettings?: () => void;
}

export const TripItineraryOutput: React.FC<TripItineraryOutputProps> = ({
  itineraryDraft,
  isDraftValid,
  fallbackRoute,
  currentMultiWaypointState,
  mapRoutePresentation,
  itineraryPlan,
  conflictAnalysis,
  dismissedConflictProposalIds,
  conflictProposalError,
  onAcceptConflictProposal,
  onRejectConflictProposal,
  googleMapsUrl,
  items,
  mapItems,
  canCalculateMultiWaypointRoute,
  multiWaypointContextKey,
  onCalculateMultiWaypointRoute,
  onOptimizeItinerary,
  optimizationNotice,
  onDismissOptimizationNotice,
  startTime,
  onStartTimeChange,
  availableDurationHours,
  onAvailableDurationHoursChange,
  coupleBudget,
  onCoupleBudgetChange,
  onSetVisitDuration,
  onRemoveStop,
  orderingMode,
  onReorderSelectedStop,
  aiQuery,
  onAiQueryChange,
  isAiRefining,
  aiRefinementError,
  onDismissAiRefinementError,
  aiRefinementResult,
  appliedRecIds,
  dismissedRecIds,
  onAiRefineSubmit,
  onAcceptRecommendation,
  onDismissRecommendation,
  focusedRoutePoiMarkerKey,
  onMarkerSelect,
  selectedMarkerKeys,
  discoveryState,
  selectedCandidateIds,
  cardRefs,
  onCardToggle,
  onFocusMarker,
  onRetryDiscovery,
  onEditTripSettings
}) => {
  const [isPlanningSettingsOpen, setIsPlanningSettingsOpen] = useState(false);

  return (
    <section
      aria-label="Trip Itinerary Output"
      data-testid="route-itinerary-draft"
      className="mb-8 rounded-2xl border border-[#EBDAD7] bg-[#FFF9F7] p-4 sm:p-6 shadow-sm"
    >
      {/* Header and Title */}
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4 border-b border-[#F0DFDC] pb-4">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-2xl bg-[#FCE1E7] text-[#BF315B] border border-[#F4CBC6] flex items-center justify-center shrink-0 shadow-2xs mt-0.5">
            <MapPin className="w-5 h-5 text-[#BF315B]" />
          </div>
          <div>
            <h2 className="text-2xl sm:text-3xl font-bold text-[#641C2C] font-playfair tracking-tight">
              Hành trình chuyến đi
            </h2>
            <p className="mt-1 text-xs sm:text-sm text-[#7A5E61]">
              Lên kế hoạch chi tiết, sẵn sàng cho chuyến đi tuyệt vời của bạn! ♡
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          {onEditTripSettings && (
            <button
              type="button"
              data-testid="edit-trip-settings-button"
              onClick={onEditTripSettings}
              className="inline-flex min-h-9 items-center gap-1.5 rounded-full border border-[#E5D0CB] bg-white px-4 py-1.5 text-xs font-semibold text-[#641C2C] shadow-xs transition-colors hover:bg-[#FDEEED] cursor-pointer"
            >
              <PenLine className="h-3.5 w-3.5 text-[#BF315B]" />
              <span>Chỉnh sửa lịch trình</span>
            </button>
          )}
          {itineraryDraft.selectedPoiCount >= 2 && (
            <button
              type="button"
              data-testid="optimize-itinerary-button"
              disabled={currentMultiWaypointState.status === 'loading'}
              onClick={onOptimizeItinerary}
              className="inline-flex min-h-9 items-center gap-1.5 rounded-full bg-[#BF315B] hover:bg-[#982E3D] active:scale-[0.98] px-4 py-1.5 text-xs font-semibold text-white shadow-xs transition-all disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer"
            >
              <Sparkles className="h-3.5 w-3.5 text-white" aria-hidden="true" />
              <span>Tối ưu thứ tự điểm dừng</span>
            </button>
          )}
          <span
            className="shrink-0 rounded-full border border-[#E5D0CB] bg-white px-4 py-1.5 text-xs font-medium text-[#641C2C]"
            aria-live="polite"
          >
            {itineraryDraft.validation.status === 'valid'
              ? `${itineraryDraft.selectedPoiCount} điểm dừng trung gian`
              : 'Chưa có thông tin'}
          </span>
        </div>
      </div>

      {/* Optimization Notice */}
      {optimizationNotice && (
        <div
          role="status"
          className="mb-4 flex items-center justify-between gap-2 rounded-xl border border-[#CDE5D8] bg-[#F2F8F5] px-3.5 py-2 text-xs font-medium text-[#1E5638]"
        >
          <span>{optimizationNotice}</span>
          <button
            type="button"
            aria-label="Đóng thông báo tối ưu"
            onClick={onDismissOptimizationNotice}
            className="rounded p-0.5 text-[#1E5638] hover:bg-[#E2EFE8]"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Multi-waypoint road route status banner */}
      <div
        aria-label="Multi-waypoint road route"
        data-testid="multi-waypoint-route"
        className="mb-6"
      >
        {currentMultiWaypointState.status === 'loading' && (
          <div role="status" className="flex items-center gap-2.5 rounded-2xl border border-[#CDE4C5] bg-[#E5F2DF] p-3.5 text-xs font-medium text-[#246B32]">
            <Loader2 className="h-4 w-4 animate-spin text-[#246B32]" aria-hidden="true" />
            <span>Đang tính toán lại lộ trình qua các điểm dừng…</span>
          </div>
        )}

        {currentMultiWaypointState.status === 'error' && (
          <div role="alert" className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#F4CBC6] bg-[#FDEEED] p-3.5 text-xs text-[#B83E4D]">
            <span>{currentMultiWaypointState.message || 'Không thể tính toán lộ trình qua các điểm dừng.'}</span>
            {canCalculateMultiWaypointRoute && (
              <button
                type="button"
                onClick={() => onCalculateMultiWaypointRoute(itineraryDraft, multiWaypointContextKey)}
                className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold text-white bg-[#B83E4D] hover:bg-[#982E3D]"
              >
                <RefreshCw className="h-3 w-3" aria-hidden="true" />
                Thử lại
              </button>
            )}
          </div>
        )}

        {currentMultiWaypointState.status === 'success' && (
          <div className="rounded-2xl border border-[#CDE4C5] bg-[#E5F2DF] px-4 py-3 sm:px-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <MapPin className="h-4 w-4 text-[#246B32]" />
                <span className="text-sm font-bold text-[#246B32]">
                  Lộ trình qua {currentMultiWaypointState.result.legs.length} chặng
                </span>
              </div>
              <div className="flex items-center gap-2 font-bold text-sm text-[#246B32]">
                <Car className="h-4 w-4 text-[#246B32]" />
                <span>
                  {formatRouteDistance(currentMultiWaypointState.result.distance_meters)} · {formatRouteDuration(currentMultiWaypointState.result.duration_seconds)}
                </span>
              </div>
            </div>
          </div>
        )}

        {currentMultiWaypointState.status === 'idle' && (
          <div className="rounded-2xl border border-[#CDE4C5] bg-[#E5F2DF] px-4 py-3 sm:px-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <MapPin className="h-4 w-4 text-[#246B32]" />
                <span className="text-sm font-bold text-[#246B32]">
                  Lộ trình trực tiếp A → B
                </span>
              </div>
              <div className="flex items-center gap-2 font-bold text-sm text-[#246B32]">
                <Car className="h-4 w-4 text-[#246B32]" />
                <span>
                  {formatRouteDistance(fallbackRoute.distance_meters)} · {formatRouteDuration(fallbackRoute.duration_seconds)}
                </span>
              </div>
            </div>
          </div>
        )}

        {!isDraftValid && (
          <p role="status" className="mt-2 rounded-xl border border-[#E5D0CB] bg-[#FFF9F7] px-3.5 py-2 text-xs text-[#7A5E61]">
            {itineraryDraft.validation.issues[0]?.message ?? 'Hành trình chưa hợp lệ.'}
          </p>
        )}

        {isDraftValid && itineraryDraft.stops.length > MAX_MULTI_WAYPOINTS && (
          <p role="status" className="mt-2 rounded-xl border border-[#E5D0CB] bg-[#FFF9F7] px-3.5 py-2 text-xs text-[#7A5E61]">
            Hành trình hỗ trợ tối đa {MAX_MULTI_WAYPOINTS} điểm dừng bao gồm A và B.
          </p>
        )}
      </div>

      {/* Time & Budget Planning Summary Bar */}
      <div data-testid="itinerary-planning-summary" className="mb-6 rounded-2xl border border-[#E5D0CB] bg-white p-4 sm:p-5 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#F0DFDC] pb-3">
          <div className="flex items-center gap-2">
            <div className="w-7 h-7 rounded-lg bg-[#FCE1E7] text-[#BF315B] flex items-center justify-center">
              <Calendar className="w-4 h-4" />
            </div>
            <span className="text-sm sm:text-base font-bold text-[#641C2C] font-playfair">
              Kế hoạch Thời gian & Ngân sách (2 người)
            </span>
          </div>
          <button
            type="button"
            onClick={() => setIsPlanningSettingsOpen(!isPlanningSettingsOpen)}
            className="inline-flex items-center gap-1 text-xs font-semibold text-[#BF315B] hover:text-[#982E3D] cursor-pointer"
          >
            <Sliders className="h-3.5 w-3.5" />
            <span>{isPlanningSettingsOpen ? 'Ẩn tùy chỉnh' : 'Tùy chỉnh thời gian & ngân sách'}</span>
            {isPlanningSettingsOpen ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
          </button>
        </div>

        {/* Collapsible settings */}
        {isPlanningSettingsOpen && (
          <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3 border-b border-[#F0DFDC] pb-4 text-xs">
            <div>
              <label className="block text-[11px] font-semibold text-[#7A5E61] mb-1">Giờ xuất phát</label>
              <input
                type="time"
                value={startTime}
                onChange={(e) => onStartTimeChange(e.target.value)}
                className="w-full rounded-lg border border-[#E5D0CB] px-2.5 py-1.5 text-xs text-[#4D1F22] focus:border-[#BF315B] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-[#7A5E61] mb-1">Quỹ thời gian</label>
              <select
                value={availableDurationHours === null ? 'full-day' : String(availableDurationHours)}
                onChange={(e) => onAvailableDurationHoursChange(e.target.value === 'full-day' ? null : parseFloat(e.target.value))}
                className="w-full rounded-lg border border-[#E5D0CB] px-2.5 py-1.5 text-xs text-[#4D1F22] focus:border-[#BF315B] focus:outline-none bg-white"
              >
                <option value="2">2 giờ</option>
                <option value="3">3 giờ</option>
                <option value="4">4 giờ</option>
                <option value="5">5 giờ</option>
                <option value="6">6 giờ</option>
                <option value="full-day">Cả ngày (Không giới hạn)</option>
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-[#7A5E61] mb-1">Ngân sách dự kiến (VNĐ)</label>
              <input
                type="number"
                step="50000"
                min="0"
                value={coupleBudget ?? ''}
                onChange={(e) => onCoupleBudgetChange(e.target.value ? parseInt(e.target.value, 10) : null)}
                placeholder="Nhập số tiền..."
                className="w-full rounded-lg border border-[#E5D0CB] px-2.5 py-1.5 text-xs text-[#4D1F22] focus:border-[#BF315B] focus:outline-none"
              />
            </div>
          </div>
        )}

        {/* Summary Stats Grid (2 Horizontal Cards) */}
        <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2">
          {/* Khối Thời gian */}
          <div className="rounded-2xl border border-[#C2E7EB] bg-[#DFF3F5] p-4 flex flex-col justify-between">
            <div className="flex items-center gap-2 mb-3">
              <div className="w-7 h-7 rounded-lg bg-[#C6EFF2] text-[#16697A] flex items-center justify-center shrink-0">
                <Clock className="w-4 h-4" />
              </div>
              <span className="font-bold text-sm sm:text-base text-[#16697A]">
                Lịch trình: {startTime} – {itineraryPlan.summary.endTime}
              </span>
            </div>

            <div className="grid grid-cols-2 items-center gap-3 pt-1">
              <div>
                <span className="block text-xs text-[#52797C] font-medium mb-0.5">Tổng thời gian</span>
                <span className="text-base sm:text-lg font-bold text-[#16697A]">
                  {formatDurationHoursMinutes(itineraryPlan.summary.totalDurationMinutes)}
                </span>
                <span className="block text-[11px] text-[#52797C] mt-0.5">
                  (Di chuyển {itineraryPlan.summary.totalTravelMinutes}p · Ghé thăm {itineraryPlan.summary.totalVisitMinutes}p)
                </span>
              </div>

              <div className="border-l border-[#C2E7EB] pl-4 flex flex-col items-start justify-center">
                <span className="block text-xs text-[#52797C] font-medium mb-1">Thời gian còn lại</span>
                {itineraryPlan.summary.timeConstraintStatus === 'within_limit' && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-[#E5F2DF] border border-[#CDE4C5] px-2.5 py-1 text-xs font-bold text-[#246B32]">
                    <Clock className="w-3.5 h-3.5 text-[#246B32]" />
                    <span>Còn {formatDurationHoursMinutes(itineraryPlan.summary.timeDifferenceMinutes)}</span>
                  </span>
                )}
                {itineraryPlan.summary.timeConstraintStatus === 'exceeded' && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-[#FCE1E7] border border-[#F4CBC6] px-2.5 py-1 text-xs font-bold text-[#BF315B]">
                    <AlertCircle className="w-3.5 h-3.5 text-[#BF315B]" />
                    <span>Vượt {formatDurationHoursMinutes(Math.abs(itineraryPlan.summary.timeDifferenceMinutes))}</span>
                  </span>
                )}
                {itineraryPlan.summary.timeConstraintStatus === 'unconstrained' && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-white/70 px-2.5 py-1 text-xs font-semibold text-[#16697A]">
                    Không giới hạn
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Khối Ngân sách */}
          <div className="rounded-2xl border border-[#FDE3B8] bg-[#FFF0D9] p-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <div className="w-8 h-8 rounded-xl bg-[#FCEBC8] text-[#9C6809] flex items-center justify-center shrink-0 mt-0.5">
                <Coins className="w-4 h-4" />
              </div>
              <div>
                <span className="block font-bold text-sm sm:text-base text-[#7D4F05]">
                  Ước tính: {itineraryPlan.summary.totalEstimatedCostVnd.toLocaleString('vi-VN')} đ
                  {coupleBudget ? ` / ${coupleBudget.toLocaleString('vi-VN')} đ` : ''}
                </span>
                <span className="block text-xs text-[#8F6A30] mt-0.5">
                  Ước tính cho 2 người · {itineraryPlan.summary.knownCostStopCount} địa điểm có giá
                  {itineraryPlan.summary.unknownCostStopCount > 0 ? ` (${itineraryPlan.summary.unknownCostStopCount} điểm chưa rõ)` : ''}
                </span>
              </div>
            </div>

            <div className="self-stretch sm:self-auto flex items-center justify-end">
              {itineraryPlan.summary.budgetStatus === 'exceeded' && (
                <div className="rounded-xl bg-[#FCE1E7] border border-[#F4CBC6] px-3.5 py-2 text-right min-w-[120px]">
                  <span className="block text-[11px] font-medium text-[#BF315B]">Vượt ngân sách</span>
                  <span className="block text-sm sm:text-base font-bold text-[#BF315B]">
                    {Math.abs(itineraryPlan.summary.budgetDifferenceVnd).toLocaleString('vi-VN')} đ
                  </span>
                </div>
              )}
              {itineraryPlan.summary.budgetStatus === 'within_budget' && (
                <div className="rounded-xl bg-[#E5F2DF] border border-[#CDE4C5] px-3.5 py-2 text-right min-w-[120px]">
                  <span className="block text-[11px] font-medium text-[#246B32]">Còn ngân sách</span>
                  <span className="block text-sm sm:text-base font-bold text-[#246B32]">
                    {itineraryPlan.summary.budgetDifferenceVnd.toLocaleString('vi-VN')} đ
                  </span>
                </div>
              )}
              {itineraryPlan.summary.budgetStatus === 'unconstrained' && (
                <div className="rounded-xl bg-white/70 border border-[#FDE3B8] px-3.5 py-2 text-right min-w-[120px]">
                  <span className="block text-xs font-semibold text-[#8F6A30]">Chưa đặt ngân sách</span>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Warning banner below (chỉ hiển thị 1 cảnh báo duy nhất nếu vượt ngân sách) */}
        {itineraryPlan.summary.budgetStatus === 'exceeded' && (
          <div className="mt-4 flex items-center gap-2 rounded-xl border border-[#F4CBC6] bg-[#FFF0F3] px-4 py-2.5 text-xs font-medium text-[#BF315B]">
            <AlertCircle className="h-4 w-4 shrink-0 text-[#BF315B]" />
            <span>
              Chi phí ước tính vượt ngân sách dự kiến {Math.abs(itineraryPlan.summary.budgetDifferenceVnd).toLocaleString('vi-VN')} đ.
            </span>
          </div>
        )}
      </div>

      {conflictAnalysis.conflicts.length > 0 && (
        <section className="mb-6 rounded-2xl border border-[#EBDAD7] bg-white p-4 shadow-sm" data-testid="itinerary-conflict-analysis">
          <div className="mb-3 flex items-center gap-2">
            <AlertCircle className="h-5 w-5 text-[#A34A4A]" aria-hidden="true" />
            <h3 className="font-semibold text-[#4D1F22]">Xung đột lịch trình</h3>
          </div>
          <ul className="mb-4 space-y-2 text-sm text-[#5E4545]">
            {conflictAnalysis.conflicts.map((conflict) => (
              <li key={conflict.id}>{conflict.message}</li>
            ))}
          </ul>
          <div className="space-y-2">
            {conflictAnalysis.proposals
              .filter((proposal) => !dismissedConflictProposalIds.has(proposal.id))
              .map((proposal) => (
                <div key={proposal.id} className="flex flex-col gap-2 rounded-xl border border-[#F0E2DF] p-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0">
                    <p className="font-medium text-[#4D1F22]">{proposal.label}</p>
                    <p className="text-sm text-[#6B5555]">{proposal.description}</p>
                    <p className="text-xs text-[#7A6363]">
                      {proposal.resolvesConflict ? 'Có thể giải quyết xung đột hiện tại.' : 'Giảm xung đột hoặc giữ nguyên để bạn quyết định.'}
                    </p>
                  </div>
                  <div className="flex shrink-0 gap-2">
                    <button type="button" className="rounded-lg bg-[#6B2D35] px-3 py-2 text-sm font-medium text-white" onClick={() => onAcceptConflictProposal(proposal)}>
                      Chấp nhận
                    </button>
                    <button type="button" className="rounded-lg border border-[#D8C2BE] px-3 py-2 text-sm text-[#5E4545]" onClick={() => onRejectConflictProposal(proposal.id)}>
                      Từ chối
                    </button>
                  </div>
                </div>
              ))}
          </div>
          {conflictProposalError && (
            <p className="mt-3 text-sm text-[#A34A4A]" role="alert">{conflictProposalError}</p>
          )}
        </section>
      )}

      {/* Prominent Online Interactive Map */}
      <div className="mb-6 rounded-2xl overflow-hidden border border-[#EBDAD7] bg-white shadow-xs" data-testid="unified-itinerary-map-container">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#EBDAD7] bg-[#FAF4F2] px-4 py-2.5 text-xs">
          <span className="flex items-center gap-1.5 font-bold text-[#4D1F22]">
            <MapPin className="h-4 w-4 text-[#B83E4D]" />
            Bản đồ lộ trình & Các điểm dừng trực tuyến
          </span>
          <span className="text-[11px] text-[#7A5E61]">
            Đường nối lộ trình OSRM, điểm xuất phát A, điểm đến B và các địa điểm dọc hành trình
          </span>
        </div>
        <ItineraryMap
          stops={[]}
          route={mapRoutePresentation.route}
          routeSource={mapRoutePresentation.source}
          googleMapsUrl={googleMapsUrl}
          routePois={mapItems}
          selectedRoutePoiMarkerKeys={selectedMarkerKeys}
          focusedRoutePoiMarkerKey={focusedRoutePoiMarkerKey}
          onSelectRoutePoi={onMarkerSelect}
          height="min(500px, 60vh)"
        />
      </div>

      {/* Natural-height itinerary timeline; this is intentionally outside the bounded panels. */}
      <section className="mb-6" data-testid="itinerary-timeline">
        <div className="mb-3 flex items-center justify-between">
          <h3 className="text-xs font-bold uppercase tracking-wider text-[#7A5E61]">
            Lịch trình ghé thăm ({itineraryDraft.selectedPoiCount} điểm dừng)
          </h3>
          <span className="text-[11px] text-[#A08285]">Tổng {itineraryDraft.stops.length} điểm chặng</span>
        </div>
        <ol className="space-y-2" aria-label="Itinerary timeline">
          {itineraryDraft.stops.map((stop, index) => {
            const scheduleItem = itineraryPlan.stops[index];
            return (
              <li key={`timeline-${stop.id}`} className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-xl border border-[#EBDAD7] bg-white px-3 py-2 text-xs">
                <span className="font-semibold text-[#4D1F22]">{index + 1}. {stop.name}</span>
                {scheduleItem && (
                  <span className="text-[#7A5E61]">
                    {scheduleItem.arrivalTime} – {scheduleItem.departureTime}
                  </span>
                )}
              </li>
            );
          })}
        </ol>
      </section>

      {/* Mobile Quick Navigation Bar (Sticky on Mobile, hidden on desktop md:) */}
      <nav
        data-testid="mobile-quick-navigation"
        aria-label="Điều hướng nhanh phần lịch trình"
        className="sticky top-16 z-20 mb-4 flex items-center justify-between gap-1.5 rounded-2xl border border-[#E5D0CB] bg-[#FAF5F2]/95 p-1.5 backdrop-blur-md shadow-xs md:hidden dark:border-[#4A3240] dark:bg-[#1E1620]/95"
      >
        <button
          type="button"
          onClick={() => {
            const el = document.getElementById('selected-stops-panel');
            if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
          }}
          className="flex flex-1 min-h-[40px] items-center justify-center gap-1.5 rounded-xl px-2 py-1.5 text-xs font-bold text-[#641C2C] transition-all hover:bg-[#FCE1E7] active:scale-[0.98] cursor-pointer dark:text-[#FDEEEF] dark:hover:bg-[#342430]"
        >
          <Calendar className="h-3.5 w-3.5 text-[#BF315B]" aria-hidden="true" />
          <span>Lịch trình ({itineraryDraft.selectedPoiCount})</span>
        </button>

        <span className="h-4 w-px bg-[#E5D0CB] dark:bg-[#4A3240]" aria-hidden="true" />

        <button
          type="button"
          onClick={() => {
            const el = document.getElementById('route-poi-panel');
            if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
          }}
          className="flex flex-1 min-h-[40px] items-center justify-center gap-1.5 rounded-xl px-2 py-1.5 text-xs font-bold text-[#641C2C] transition-all hover:bg-[#FCE1E7] active:scale-[0.98] cursor-pointer dark:text-[#FDEEEF] dark:hover:bg-[#342430]"
        >
          <MapPin className="h-3.5 w-3.5 text-[#BF315B]" aria-hidden="true" />
          <span>Địa điểm ({items.length})</span>
        </button>

        <span className="h-4 w-px bg-[#E5D0CB] dark:bg-[#4A3240]" aria-hidden="true" />

        <button
          type="button"
          onClick={() => {
            const el = document.getElementById('ai-itinerary-refinement-section');
            if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
          }}
          className="flex flex-1 min-h-[40px] items-center justify-center gap-1.5 rounded-xl bg-[#FCE1E7] px-2 py-1.5 text-xs font-bold text-[#BF315B] transition-all hover:bg-[#F8CCD5] active:scale-[0.98] cursor-pointer dark:bg-[#342430] dark:text-[#F39EA7]"
        >
          <Bot className="h-3.5 w-3.5 text-[#BF315B] dark:text-[#F39EA7]" aria-hidden="true" />
          <span>Trợ lý AI</span>
        </button>
      </nav>

      {/* Main Unified Workspace: Selected Stops on Left, Candidate POIs on Right */}
      <div className="grid min-w-0 items-stretch gap-6 grid-cols-1 lg:grid-cols-12" data-testid="itinerary-two-panel-layout">
        {/* Stops Sequence (Left Column - 5 cols) */}
        <div id="selected-stops-panel" className="scroll-mt-28 min-w-0 rounded-2xl border border-[#E5D0CB] bg-white p-4 shadow-xs sm:p-5 lg:col-span-5" data-testid="selected-stops-panel" data-ordering-mode={orderingMode}>
          <div className="mb-4 flex shrink-0 items-center justify-between border-b border-[#F0DFDC] pb-3">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-xl bg-[#FCE1E7] text-[#BF315B] flex items-center justify-center shrink-0">
                <MapPin className="w-4 h-4 text-[#BF315B]" />
              </div>
              <h3 className="font-playfair text-lg sm:text-xl font-bold text-[#641C2C]">
                Điểm dừng đã chọn ({itineraryDraft.selectedPoiCount})
              </h3>
            </div>
            <span className="text-xs font-medium text-[#7A5E61]">
              Tổng {itineraryDraft.stops.length} điểm chặng
            </span>
          </div>
          <div data-testid="selected-stops-content">
          {isDraftValid ? (
            <ol className="space-y-2.5" aria-label="Intended itinerary stop sequence">
              {itineraryDraft.stops.map((stop, index) => {
                const isPoi = stop.stopType === 'poi';
                const selectionId = stop.stopType === 'poi' ? stop.selectionId : null;
                const selectionOrder = stop.stopType === 'poi' ? stop.selectionOrder : null;
                const scheduleItem = itineraryPlan.stops[index];
                const roleLabel = stop.stopType === 'origin'
                  ? 'ĐIỂM XUẤT PHÁT'
                  : stop.stopType === 'destination'
                    ? 'ĐIỂM ĐẾN'
                    : `ĐIỂM DỪNG ${selectionOrder}`;
                const markerLabel = stop.stopType === 'origin'
                  ? 'A'
                  : stop.stopType === 'destination'
                    ? 'B'
                    : String(selectionOrder);

                const leg = currentMultiWaypointState.status === 'success' && index > 0
                  ? currentMultiWaypointState.result.legs[index - 1]
                  : null;

                const poiColors = isPoi
                  ? getPoiCardColor(stop.category, selectionOrder ?? index)
                  : { bg: '', border: '' };

                const illustration = isPoi
                  ? resolveVenueIllustration({
                      id: stop.sourcePoiId || stop.id,
                      name: stop.name,
                      category: stop.category
                    })
                  : null;

                return (
                  <React.Fragment key={stop.id}>
                    {index > 0 && (
                      <li aria-hidden="true" className="flex items-center gap-2 py-1 pl-3.5 text-[#7A5E61]">
                        <ArrowDown className="h-3.5 w-3.5 shrink-0 text-[#BF315B]" />
                        {leg && (
                          <span className="text-[11px] font-medium text-[#7A5E61]">
                            Chặng {index}: {formatRouteDistance(leg.distance_meters)} · {formatRouteDuration(leg.duration_seconds)}
                          </span>
                        )}
                      </li>
                    )}
                    <li
                      draggable={isPoi}
                      tabIndex={isPoi ? 0 : undefined}
                      onDragStart={(event) => {
                        if (selectionId) event.dataTransfer.setData('text/plain', selectionId);
                      }}
                      onDragOver={(event) => {
                        if (isPoi) event.preventDefault();
                      }}
                      onDrop={(event) => {
                        event.preventDefault();
                        if (selectionId) {
                          const sourceSelectionId = event.dataTransfer.getData('text/plain');
                          if (sourceSelectionId) {
                            const targetRect = event.currentTarget.getBoundingClientRect();
                            onReorderSelectedStop(
                              sourceSelectionId,
                              selectionId,
                              event.clientY > targetRect.top + targetRect.height / 2
                            );
                          }
                        }
                      }}
                      onKeyDown={(event) => {
                        if (!isPoi || !selectionId || (event.key !== 'ArrowUp' && event.key !== 'ArrowDown')) return;
                        const poiStops = itineraryDraft.stops.filter(
                          (item): item is Extract<typeof item, { stopType: 'poi' }> => item.stopType === 'poi'
                        );
                        const currentIndex = poiStops.findIndex((item) => item.selectionId === selectionId);
                        const target = poiStops[currentIndex + (event.key === 'ArrowUp' ? -1 : 1)];
                        if (target?.selectionId) {
                          event.preventDefault();
                          onReorderSelectedStop(selectionId, target.selectionId);
                        }
                      }}
                      className={`flex flex-col gap-2 rounded-2xl border shadow-xs transition-all ${
                        stop.stopType === 'origin' || stop.stopType === 'destination'
                          ? 'border-[#BEE0F5] bg-[#DFEDF9] p-3.5 sm:p-4'
                          : 'border-[#CCDCC3] bg-[#E8F0E3] p-2.5 sm:p-3 hover:border-[#B5CCAA]'
                      }`}
                      data-stop-type={stop.stopType}
                    >
                      {isPoi && illustration ? (
                        <div className="flex flex-col sm:flex-row items-start gap-3">
                          {/* Thumbnail on the left (40–42% width, rounded-xl, object-cover) */}
                          <div className="relative shrink-0 w-full sm:w-[41%] h-[120px] sm:h-[132px] rounded-xl overflow-hidden bg-white/70 border border-[#CCDCC3] shadow-2xs">
                            <img
                              src={illustration.imageMeta.path}
                              alt={stop.name}
                              loading="lazy"
                              className="w-full h-full object-cover transition-transform duration-300 hover:scale-105"
                              onError={(e) => {
                                e.currentTarget.src = '/images/venues/fallback.webp';
                              }}
                            />
                            <div className="absolute top-1.5 left-1.5">
                              <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#BF315B] text-white text-[11px] font-bold shadow-xs">
                                {markerLabel}
                              </span>
                            </div>
                          </div>

                          {/* Details on the right */}
                          <div className="min-w-0 flex-1 w-full flex flex-col justify-between min-h-[120px] sm:min-h-[132px] py-0.5">
                            <div>
                              <div className="flex items-start justify-between gap-1.5">
                                <span className="block text-[10px] font-bold uppercase tracking-wider text-[#BF315B]">
                                  {roleLabel}
                                </span>
                                {selectionId && (
                                  <button
                                    type="button"
                                    aria-label={`Remove ${stop.name} from selected stops`}
                                    onClick={() => onRemoveStop(selectionId)}
                                    className="inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold text-[#BF315B] hover:bg-[#DCE7D6] transition-colors cursor-pointer"
                                  >
                                    <X className="h-3.5 w-3.5" aria-hidden="true" />
                                    <span className="hidden sm:inline">Bỏ điểm này</span>
                                  </button>
                                )}
                              </div>
                              <h4 className="text-sm sm:text-base font-bold text-[#641C2C] leading-snug break-words mt-0.5">
                                {stop.name}
                              </h4>

                              {(stop.category || stop.address) && (
                                <p className="mt-1 text-xs text-[#3F3030] line-clamp-2">
                                  {[stop.category ? localizeCategory(stop.category) : null, stop.address].filter(Boolean).join(' · ')}
                                </p>
                              )}
                            </div>

                            {/* Attribution line */}
                            <p className="mt-1.5 text-[10px] text-[#6E7B68]">
                              {illustration.attributionText}
                            </p>
                          </div>
                        </div>
                      ) : (
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex items-start gap-3 flex-1 min-w-0">
                            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold shadow-2xs bg-[#17649A] text-white">
                              {markerLabel}
                            </span>
                            <div className="min-w-0 flex-1">
                              <span className="block text-[10px] font-bold uppercase tracking-wider text-[#17649A]">
                                {roleLabel}
                              </span>
                              <span className="block break-words text-sm sm:text-base font-bold mt-0.5 text-[#17649A]">
                                {stop.name}
                              </span>
                            </div>
                          </div>
                        </div>
                      )}

                      {/* Timeline details */}
                      {scheduleItem && (
                        <div className={`mt-1 border-t pt-2 text-xs ${
                          stop.stopType === 'origin' || stop.stopType === 'destination'
                            ? 'border-[#BEE0F5]/70'
                            : 'border-[#D4DFCD]'
                        }`}>
                          {stop.stopType === 'origin' && (
                            <p className="text-[11px] text-[#17649A]">
                              🕒 Xuất phát lúc: <strong className="font-bold text-[#17649A]">{scheduleItem.departureTime}</strong>
                            </p>
                          )}
                          {stop.stopType === 'destination' && (
                            <p className="text-[11px] text-[#17649A]">
                              🏁 Dự kiến đến lúc: <strong className="font-bold text-[#17649A]">{scheduleItem.arrivalTime}</strong>
                            </p>
                          )}
                          {isPoi && (
                            <div className="space-y-1.5">
                              <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-xs text-[#7A5E61]">
                                <span>
                                  🕒 Đến: <strong className="text-[#641C2C] font-bold">{scheduleItem.arrivalTime}</strong> · Rời đi: <strong className="text-[#641C2C] font-bold">{scheduleItem.departureTime}</strong>
                                </span>
                                <span className="inline-flex items-center gap-1 text-xs">
                                  <span>Thời gian lưu lại:</span>
                                  <select
                                    aria-label={`Thời gian tham quan ${stop.name}`}
                                    value={scheduleItem.visitDurationMinutes}
                                    onChange={(e) => onSetVisitDuration(selectionId ?? stop.id, parseInt(e.target.value, 10))}
                                    className="rounded-lg border border-[#CCDCC3] bg-white px-2 py-0.5 text-xs font-bold text-[#641C2C] focus:border-[#BF315B] focus:outline-none cursor-pointer"
                                  >
                                    <option value={15}>15 phút</option>
                                    <option value={30}>30 phút</option>
                                    <option value={45}>45 phút</option>
                                    <option value={60}>60 phút (1h)</option>
                                    <option value={75}>75 phút (1h15)</option>
                                    <option value={90}>90 phút (1h30)</option>
                                    <option value={120}>120 phút (2h)</option>
                                  </select>
                                </span>
                              </div>
                              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
                                <span className={scheduleItem.priceStatus === 'unknown' ? 'text-[#7A5E61] italic' : 'text-[#641C2C] font-semibold'}>
                                  💰 {scheduleItem.priceDescription}
                                </span>
                                {scheduleItem.openingHoursStatus === 'verified_open' && (
                                  <span className="font-medium text-[#246B32] inline-flex items-center gap-1">
                                    <span className="w-2 h-2 rounded-full bg-[#246B32] inline-block" />
                                    Mở cửa ({scheduleItem.openingHoursRaw})
                                  </span>
                                )}
                                {scheduleItem.openingHoursStatus === 'verified_closed' && (
                                  <span className="font-semibold text-[#BF315B] inline-flex items-center gap-1">
                                    <span className="w-2 h-2 rounded-full bg-[#BF315B] inline-block" />
                                    {scheduleItem.openingHoursWarning}
                                  </span>
                                )}
                                {scheduleItem.openingHoursStatus === 'unverified' && (
                                  <span className="text-[#7A5E61] italic inline-flex items-center gap-1">
                                    <span className="w-2 h-2 rounded-full bg-gray-400 inline-block" />
                                    {scheduleItem.openingHoursWarning}
                                  </span>
                                )}
                              </div>
                            </div>
                          )}
                        </div>
                      )}
                    </li>
                  </React.Fragment>
                );
              })}
            </ol>
          ) : (
            <p role="status" className="rounded-xl border border-[#E5D0CB] bg-white px-3 py-2 text-xs text-[#7A5E61]">
              {itineraryDraft.validation.issues[0]?.message ?? 'Hành trình chưa hợp lệ.'}
            </p>
          )}
          </div>
        </div>

        {/* Candidate POIs Discovery List (Right Column - 7 cols) */}
        <div id="route-poi-panel" className="scroll-mt-28 route-poi-grid-item min-h-0 min-w-0 self-stretch flex flex-col lg:col-span-7" data-testid="route-poi-panel">
          <RoutePoiCandidateList
            state={discoveryState}
            items={items}
            selectedIds={selectedCandidateIds}
            cardRefs={cardRefs}
            onCardToggle={onCardToggle}
            onFocusMarker={onFocusMarker}
            onRetry={onRetryDiscovery}
          />
        </div>
      </div>

      {/* AI-Powered Itinerary Refinement Assistant */}
      <div
        id="ai-itinerary-refinement-section"
        data-testid="ai-itinerary-refinement-section"
        className="scroll-mt-28 mt-6 rounded-2xl border border-[#E5D4C5] bg-[#FAF5F2] p-5 sm:p-6 shadow-xs"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E5D4C5] pb-4">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#FCE1E7] text-[#B53649] shadow-xs">
              <Bot className="h-5 w-5" />
            </span>
            <div>
              <h4 className="font-playfair text-xl sm:text-2xl font-bold text-[#641C2C]">
                Trợ lý AI lập kế hoạch & tinh chỉnh hành trình
              </h4>
              <p className="mt-0.5 text-xs text-[#7A5E61]">
                Gợi ý điều chỉnh lịch trình theo mong muốn của bạn.
              </p>
            </div>
          </div>
        </div>

        {/* Prompt input and action button */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            onAiRefineSubmit();
          }}
          className="mt-4 flex flex-col gap-3"
        >
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
            <div className="relative flex-1">
              <input
                type="text"
                data-testid="ai-refine-input"
                value={aiQuery}
                onChange={(e) => onAiQueryChange(e.target.value)}
                placeholder="VD: Tui muốn đi date nhẹ nhàng, có cafe với chỗ ngắm cảnh, khoảng 3 tiếng..."
                disabled={isAiRefining}
                className="h-12 w-full rounded-xl border border-[#E5D4C5] bg-white px-4 text-base sm:text-sm text-[#3F3030] placeholder:text-[#A08285] transition-colors focus:border-[#B53649] focus:outline-none focus:ring-1 focus:ring-[#B53649] disabled:opacity-60"
              />
            </div>
            <button
              type="submit"
              data-testid="ai-refine-submit-button"
              disabled={isAiRefining || !aiQuery.trim()}
              className="inline-flex h-12 shrink-0 items-center justify-center gap-2 rounded-xl bg-[#B53649] px-6 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-[#982E3D] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B53649]/40 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {isAiRefining ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Đang phân tích…</span>
                </>
              ) : (
                <>
                  <Send className="h-4 w-4" />
                  <span>Phân tích & Tinh chỉnh</span>
                </>
              )}
            </button>
          </div>

          {/* Quick suggestion prompt chips */}
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <span className="text-xs font-medium text-[#641C2C]">Gợi ý nhanh:</span>
            {[
              { label: 'Date nhẹ nhàng, có cafe & ngắm cảnh', icon: Coffee, query: 'Date nhẹ nhàng, có cafe & ngắm cảnh' },
              { label: 'Ngân sách dưới 500k cho 2 người', icon: Coins, query: 'Ngân sách dưới 500k cho 2 người' },
              { label: 'Lịch trình hơi dày, giảm bớt điểm', icon: Clock, query: 'Lịch trình hơi dày, giảm bớt điểm' },
              { label: 'Ưu tiên lãng mạn, yên tĩnh', icon: Heart, query: 'Ưu tiên lãng mạn, yên tĩnh' },
              { label: 'Sắp xếp lại thứ tự tối ưu', icon: RefreshCw, query: 'Sắp xếp lại thứ tự tối ưu' }
            ].map((chip) => {
              const IconComp = chip.icon;
              return (
                <button
                  key={chip.label}
                  type="button"
                  data-testid="ai-quick-prompt-chip"
                  onClick={() => {
                    onAiQueryChange(chip.query);
                    onAiRefineSubmit(chip.query);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-full border border-[#E5D4C5] bg-[#F5E8D8] px-3 py-1.5 text-xs text-[#3F3030] transition-colors hover:border-[#B53649] hover:bg-[#FBE9E4] hover:text-[#641C2C]"
                >
                  <IconComp className="h-3.5 w-3.5 text-[#641C2C]" />
                  <span>{chip.label}</span>
                </button>
              );
            })}
          </div>
        </form>

        {/* Error notice */}
        {aiRefinementError && (
          <div
            role="alert"
            className="mt-4 flex items-center justify-between gap-2 rounded-xl border border-[#F4CBC6] bg-[#FDEEED] p-3.5 text-xs text-[#B53649]"
          >
            <div className="flex items-center gap-2">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{aiRefinementError}</span>
            </div>
            <button
              type="button"
              onClick={onDismissAiRefinementError}
              className="rounded p-1 hover:bg-[#F8D7D4]"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {/* AI Assessment & Proposals Result */}
        {aiRefinementResult && (
          <div data-testid="ai-refine-results-block" className="mt-5 space-y-4 pt-4 border-t border-[#E5D4C5]">
            {/* Intent & Assessment Card */}
            <div className="rounded-xl border border-[#E5D4C5] bg-[#FBF0E1] p-4 sm:p-5">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E5D4C5]/60 pb-3">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-playfair text-lg sm:text-xl font-bold text-[#641C2C]">Đánh giá từ AI</span>
                  <span className="rounded-md bg-[#FAF5F2] border border-[#E5D4C5] px-2.5 py-0.5 text-xs text-[#3F3030]">
                    Nhịp độ: <strong>{aiRefinementResult.itinerary_assessment.pace === 'relaxed' ? 'Thư thả' : aiRefinementResult.itinerary_assessment.pace === 'busy' ? 'Bận rộn / Dày' : 'Cân bằng'}</strong>
                  </span>
                  <span className={`rounded-md border px-2.5 py-0.5 text-xs font-semibold ${
                    aiRefinementResult.itinerary_assessment.time_feasibility === 'infeasible'
                      ? 'bg-[#FDEEED] border-[#F4CBC6] text-[#B53649]'
                      : aiRefinementResult.itinerary_assessment.time_feasibility === 'tight'
                        ? 'bg-[#FFF8E7] border-[#F0DFDC] text-[#B87A00]'
                        : 'bg-[#E5F2DF] border-[#CDE5D8] text-[#246B32]'
                  }`}>
                    Thời gian: {aiRefinementResult.itinerary_assessment.time_feasibility === 'infeasible' ? 'Vượt giờ' : aiRefinementResult.itinerary_assessment.time_feasibility === 'tight' ? 'Khá sát giờ' : 'Khả thi'}
                  </span>
                </div>
              </div>

              <p className="mt-3 text-sm leading-[1.6] text-[#3F3030]">
                {aiRefinementResult.itinerary_assessment.summary}
              </p>

              {aiRefinementResult.itinerary_assessment.issues.length > 0 && (
                <div className="mt-3 space-y-1.5 pt-2 border-t border-[#E5D4C5]/40">
                  {aiRefinementResult.itinerary_assessment.issues.map((issue, idx) => (
                    <p key={idx} className="flex items-center gap-2 text-xs text-[#B53649]">
                      <AlertCircle className="h-3.5 w-3.5 shrink-0 text-[#B53649]" />
                      <span>{issue}</span>
                    </p>
                  ))}
                </div>
              )}
            </div>

            {/* Recommendations Proposals */}
            <div>
              <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                <h5 className="font-playfair text-lg sm:text-xl font-bold text-[#641C2C]">
                  Đề xuất điều chỉnh ({aiRefinementResult.recommendations.filter(r => !dismissedRecIds.has(r.id)).length} đề xuất)
                </h5>
                <span className="text-xs text-[#7A5E61]">Bạn có toàn quyền Áp dụng hoặc Bỏ qua</span>
              </div>

              {aiRefinementResult.recommendations.filter(r => !dismissedRecIds.has(r.id)).length === 0 ? (
                <p className="text-xs italic text-[#7A5E61] bg-[#FAF5F2] p-3.5 rounded-xl border border-[#E5D4C5]">
                  Tất cả các đề xuất đã được xem xét hoặc bỏ qua.
                </p>
              ) : (
                <div className="space-y-3.5">
                  {aiRefinementResult.recommendations
                    .filter((rec) => !dismissedRecIds.has(rec.id))
                    .map((rec) => {
                      const targetPoiName = rec.replacement_poi_name || rec.replacement_poi?.name;
                      const targetPoiId = rec.replacement_poi_id || rec.replacement_poi?.poi_id;

                      let isApplied = false;
                      if (appliedRecIds.has(rec.id)) {
                        if (rec.type === 'add_stop' || rec.type === 'replace_stop') {
                          isApplied = itineraryDraft.stops.some(
                            (s) =>
                              s.stopType === 'poi' &&
                              ((targetPoiName && s.name.trim().toLowerCase() === targetPoiName.trim().toLowerCase()) ||
                               (targetPoiId && (s.id === targetPoiId || s.selectionId.includes(targetPoiId))))
                          );
                        } else if (rec.type === 'remove_stop') {
                          const oldName = rec.target_stop_name;
                          const oldId = rec.target_stop_id;
                          isApplied = !itineraryDraft.stops.some(
                            (s) =>
                              s.stopType === 'poi' &&
                              ((oldName && s.name.trim().toLowerCase() === oldName.trim().toLowerCase()) ||
                               (oldId && (s.id === oldId || s.selectionId.includes(oldId))))
                          );
                        } else {
                          isApplied = true;
                        }
                      }

                      const candPoi = rec.replacement_poi
                        || aiRefinementResult?.candidate_pois?.find(
                          (c) =>
                            (rec.replacement_poi_id && c.poi_id === rec.replacement_poi_id) ||
                            (rec.replacement_poi_name && c.name.trim().toLowerCase() === rec.replacement_poi_name.trim().toLowerCase())
                        );

                      return (
                        <div
                          key={rec.id}
                          data-testid={`ai-recommendation-${rec.id}`}
                          className={`rounded-xl border p-4 sm:p-5 transition-colors ${
                            isApplied
                              ? 'border-[#CDE5D8] bg-[#E5F2DF]'
                              : 'border-[#E5D4C5] bg-[#FBF0E1] shadow-xs hover:border-[#D5BCB7]'
                          }`}
                        >
                          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                            <div className="flex-1 min-w-0">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className={`rounded-md px-2.5 py-0.5 text-xs font-bold ${
                                  rec.type === 'remove_stop'
                                    ? 'bg-[#FDEEED] text-[#B53649] border border-[#F4CBC6]'
                                    : rec.type === 'add_stop'
                                      ? 'bg-[#E5F2DF] text-[#246B32] border border-[#CDE5D8]'
                                    : rec.type === 'replace_stop'
                                      ? 'bg-[#FCE1E7] text-[#641C2C] border border-[#F0C4CC]'
                                      : rec.type === 'adjust_duration'
                                        ? 'bg-[#FFF8E7] text-[#9A6200] border border-[#F0DFDC]'
                                        : rec.type === 'reorder_stops'
                                          ? 'bg-[#F3EAFD] text-[#6929C4] border border-[#E3D4F5]'
                                          : 'bg-[#F5E8D8] text-[#3F3030] border border-[#E5D4C5]'
                                }`}>
                                  {rec.type === 'remove_stop' && 'Bớt điểm dừng'}
                                  {rec.type === 'replace_stop' && 'Đổi điểm dừng'}
                                  {rec.type === 'adjust_duration' && 'Chỉnh thời gian'}
                                  {rec.type === 'reorder_stops' && 'Tối ưu thứ tự'}
                                  {rec.type === 'general_advice' && 'Lời khuyên'}
                                  {rec.type === 'add_stop' && 'Thêm điểm dừng'}
                                </span>

                                {rec.type === 'replace_stop' ? (
                                  <div className="flex flex-wrap items-center gap-1.5 text-xs sm:text-sm">
                                    <span className="font-semibold text-[#3F3030]">
                                      {rec.target_stop_name || 'Điểm hiện tại'}
                                    </span>
                                    <span className="inline-flex items-center gap-1 font-semibold text-[#B77928] bg-[#FDF4E7] border border-[#E5D4C5] px-2 py-0.5 rounded-md">
                                      <ArrowRight className="h-3 w-3" />
                                      Thay bằng:
                                    </span>
                                    <span className="font-bold text-[#246B32]">
                                      {rec.replacement_poi_name}
                                    </span>
                                  </div>
                                ) : (
                                  <>
                                    {rec.target_stop_name && (
                                      <span className="text-xs sm:text-sm font-semibold text-[#3F3030]">
                                        {rec.target_stop_name}
                                      </span>
                                    )}
                                    {rec.type === 'adjust_duration' && rec.proposed_duration_minutes && (
                                      <span className="text-xs sm:text-sm font-semibold text-[#3F3030]">
                                        → {rec.proposed_duration_minutes} phút
                                      </span>
                                    )}
                                  </>
                                )}
                              </div>

                              {/* Structured POI Recommendation Card */}
                              {(rec.type === 'add_stop' || rec.type === 'replace_stop') && candPoi && (
                                <div className="mt-2.5 rounded-lg border border-[#E5D4C5] bg-white p-3 shadow-2xs">
                                  <div className="flex flex-wrap items-baseline justify-between gap-1.5">
                                    <h5 className="font-bold text-sm text-[#3F3030]">
                                      {candPoi.name}
                                    </h5>
                                    {candPoi.category && (
                                      <span className="inline-flex items-center rounded-md bg-[#FFF0D9] px-2 py-0.5 text-[11px] font-semibold text-[#9C6809] border border-[#FDE3B8]">
                                        {candPoi.category}
                                      </span>
                                    )}
                                  </div>

                                  {(candPoi.address || candPoi.district) && (
                                    <div className="mt-1 flex items-center gap-1 text-xs text-[#7A5E61]">
                                      <MapPin className="h-3 w-3 shrink-0 text-[#BF315B]" />
                                      <span className="truncate">{candPoi.address || candPoi.district}</span>
                                    </div>
                                  )}

                                  <div className="mt-2 flex flex-wrap items-center gap-x-3.5 gap-y-1 text-xs">
                                    {candPoi.rating && (
                                      <span className="inline-flex items-center gap-1 font-bold text-[#D97706]">
                                        <Star className="h-3 w-3 fill-[#D97706] text-[#D97706]" />
                                        <span>{candPoi.rating.toFixed(1)}/5</span>
                                        {candPoi.review_count && (
                                          <span className="text-[11px] font-normal text-[#7A5E61]">
                                            ({candPoi.review_count} đánh giá)
                                          </span>
                                        )}
                                      </span>
                                    )}
                                    {(candPoi.price_min || candPoi.price_max) && (
                                      <span className="inline-flex items-center gap-1 font-semibold text-[#641C2C]">
                                        <Coins className="h-3 w-3 text-[#641C2C]" />
                                        <span>
                                          {candPoi.price_min && candPoi.price_max
                                            ? `${(candPoi.price_min / 1000).toFixed(0)}k - ${(candPoi.price_max / 1000).toFixed(0)}k`
                                            : candPoi.price_min
                                              ? `từ ${(candPoi.price_min / 1000).toFixed(0)}k`
                                              : `đến ${(candPoi.price_max! / 1000).toFixed(0)}k`}
                                        </span>
                                      </span>
                                    )}
                                    {typeof candPoi.route_proximity_meters === 'number' && (
                                      <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#246B32]">
                                        <Navigation className="h-3 w-3" />
                                        <span>
                                          {candPoi.route_proximity_meters < 1000
                                            ? `Cách lộ trình ${Math.round(candPoi.route_proximity_meters)}m`
                                            : `Cách lộ trình ${(candPoi.route_proximity_meters / 1000).toFixed(1)}km`}
                                        </span>
                                      </span>
                                    )}
                                  </div>
                                </div>
                              )}

                              <p className="mt-2 text-xs leading-relaxed text-[#3F3030]">
                                {rec.reason}
                              </p>

                              <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs">
                                <span className="inline-flex items-center gap-1 text-[#246B32] font-medium">
                                  <Check className="h-3.5 w-3.5" />
                                  <span>{rec.benefit}</span>
                                </span>
                                {rec.trade_off && (
                                  <span className="inline-flex items-center gap-1 text-[#7A5E61] italic">
                                    <AlertCircle className="h-3.5 w-3.5 text-[#B53649]" />
                                    <span>{rec.trade_off}</span>
                                  </span>
                                )}
                              </div>
                            </div>

                            {/* Action buttons */}
                            <div className="flex shrink-0 items-center gap-2 pt-2 sm:pt-0">
                              {isApplied ? (
                                <span className="inline-flex items-center gap-1.5 rounded-lg bg-[#E5F2DF] px-3 py-1.5 text-xs font-bold text-[#246B32] border border-[#CDE5D8]">
                                  <CheckCircle2 className="h-4 w-4" />
                                  Đã áp dụng
                                </span>
                              ) : (
                                <>
                                  <button
                                    type="button"
                                    data-testid={`accept-rec-${rec.id}`}
                                    onClick={() => onAcceptRecommendation(rec)}
                                    className="inline-flex min-h-8 items-center gap-1.5 rounded-lg bg-[#246B32] px-3 py-1.5 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-[#1b5327] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#246B32]/40"
                                  >
                                    <Check className="h-3.5 w-3.5" />
                                    Áp dụng
                                  </button>
                                  <button
                                    type="button"
                                    data-testid={`dismiss-rec-${rec.id}`}
                                    onClick={() => onDismissRecommendation(rec.id)}
                                    className="inline-flex min-h-8 items-center gap-1.5 rounded-lg border border-[#E5D4C5] bg-white px-2.5 py-1.5 text-xs font-medium text-[#3F3030] transition-colors hover:bg-[#FAF5F2] focus-visible:outline-none"
                                  >
                                    Bỏ qua
                                  </button>
                                </>
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </section>
  );
};
