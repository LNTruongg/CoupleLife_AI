import React, { type RefObject, useState, useMemo, useEffect } from 'react';
import {
  AlertCircle,
  Check,
  ChevronDown,
  ChevronUp,
  Clock3,
  DollarSign,
  Loader2,
  MapPin,
  Plus,
  RefreshCw,
  Search,
  Star,
  X
} from 'lucide-react';
import type { RoutePoiCandidate } from '../../services/routePoiTypes.ts';
import type { RoutePoiDiscoveryState } from '../../services/routePoiLifecycle.ts';
import type { RoutePoiDisplayItem } from './routePoiPresentation.ts';
import {
  formatRoutePoiDistance,
  formatRoutePoiPrice,
  formatRoutePoiProgress,
  getRoutePoiReasonLabels,
  getRoutePoiScoreSignals
} from './routePoiPresentation.ts';
import { removeVietnameseDiacritics } from '../../data/hcmLocations.ts';

function getCandidateName(candidate: RoutePoiCandidate): string {
  return candidate.name?.trim() || 'Place name unavailable';
}

function getCandidateLocation(candidate: RoutePoiCandidate): string | null {
  return candidate.address?.trim() || candidate.district?.trim() || null;
}

function isValidRating(value: number | null | undefined): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 5;
}

function isValidReviewCount(value: number | null | undefined): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0;
}

function localizeDistance(rawDistance: string | null): string | null {
  if (!rawDistance) return null;
  return rawDistance.replace(/(\d+(?:,\d+)?)\s*m\s*from\s*route/i, 'Cách tuyến đường $1 m');
}

function localizeProgress(rawProgress: string | null): string | null {
  if (!rawProgress) return null;
  return rawProgress.replace(/(\d+%\s*)along\s*the\s*route/i, 'Tiến độ tuyến đường: $1');
}

function localizeReason(reason: string): string {
  const map: Record<string, string> = {
    'Close to the route': 'Gần tuyến đường',
    'Matches a preferred category': 'Phù hợp danh mục yêu thích',
    'Matches your preferences': 'Phù hợp sở thích',
    'Highly rated': 'Đánh giá cao',
    'Further along the route': 'Nằm tiếp trên tuyến đường',
    'Adds category variety': 'Đa dạng trải nghiệm',
    'Place details are available': 'Đầy đủ thông tin quán'
  };
  return map[reason] ?? reason;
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

function getCategoryColor(category: string | null | undefined): { bg: string; text: string; border: string } {
  if (!category) return { bg: 'bg-[#FFF0D9]', text: 'text-[#9C6809]', border: 'border-[#FDE3B8]' };
  const lower = category.toLowerCase();
  if (lower.includes('cà phê') || lower.includes('cafe') || lower.includes('tráng miệng') || lower.includes('dessert')) {
    return { bg: 'bg-[#FCE1E7]', text: 'text-[#BF315B]', border: 'border-[#F9CCD5]' };
  }
  if (lower.includes('nhà hàng') || lower.includes('restaurant')) {
    return { bg: 'bg-[#F1E5F8]', text: 'text-[#6B3B8A]', border: 'border-[#E2CEF0]' };
  }
  if (lower.includes('quán ăn') || lower.includes('food') || lower.includes('ẩm thực')) {
    return { bg: 'bg-[#FFF0D9]', text: 'text-[#9C6809]', border: 'border-[#FDE3B8]' };
  }
  return { bg: 'bg-[#DFF3F5]', text: 'text-[#16697A]', border: 'border-[#C2E7EB]' };
}

function localizeScoreLabel(key: string, defaultLabel: string): string {
  const map: Record<string, string> = {
    route_proximity: 'Độ gần tuyến đường',
    preference_relevance: 'Phù hợp sở thích',
    poi_quality: 'Chất lượng địa điểm',
    route_progression: 'Tiến độ tuyến đường',
    category_diversity: 'Đa dạng danh mục',
    data_confidence: 'Độ tin cậy dữ liệu'
  };
  return map[key] ?? defaultLabel;
}

export interface RoutePoiCandidateListProps {
  state: RoutePoiDiscoveryState;
  items: RoutePoiDisplayItem[];
  selectedIds: Set<string>;
  cardRefs: RefObject<Map<string, HTMLElement>>;
  onCardToggle: (selectionId: string, markerKey: string) => void;
  onFocusMarker: (markerKey: string) => void;
  onRetry: () => void;
}

export const RoutePoiCandidateList: React.FC<RoutePoiCandidateListProps> = ({
  state,
  items,
  selectedIds,
  cardRefs,
  onCardToggle,
  onFocusMarker,
  onRetry
}) => {
  const [searchQuery, setSearchQuery] = useState('');

  const INITIAL_MOBILE_COUNT = 3;
  const MOBILE_PAGE_STEP = 5;

  const [mobileVisibleCount, setMobileVisibleCount] = useState(INITIAL_MOBILE_COUNT);
  const [isMobile, setIsMobile] = useState<boolean>(() => {
    if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
      return window.matchMedia('(max-width: 767px)').matches;
    }
    return false;
  });

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const media = window.matchMedia('(max-width: 767px)');
    const listener = (e: MediaQueryListEvent) => setIsMobile(e.matches);
    if (media.addEventListener) {
      media.addEventListener('change', listener);
    } else {
      media.addListener(listener);
    }
    return () => {
      if (media.removeEventListener) {
        media.removeEventListener('change', listener);
      } else {
        media.removeListener(listener);
      }
    };
  }, []);

  // Reset mobile visible limit whenever user types a new search query
  useEffect(() => {
    setMobileVisibleCount(INITIAL_MOBILE_COUNT);
  }, [searchQuery]);

  const response = state.status === 'success' || state.status === 'empty'
    ? state.response
    : null;

  const filteredItems = useMemo(() => {
    const q = removeVietnameseDiacritics(searchQuery);
    if (!q) return items;
    return items.filter((item) => {
      const c = item.candidate;
      const name = removeVietnameseDiacritics(c.name || '');
      const cat = removeVietnameseDiacritics(c.category || '');
      const addr = removeVietnameseDiacritics(c.address || '');
      const dist = removeVietnameseDiacritics(c.district || '');
      return name.includes(q) || cat.includes(q) || addr.includes(q) || dist.includes(q);
    });
  }, [items, searchQuery]);

  const displayedItems = useMemo(() => {
    if (!isMobile) return filteredItems;
    return filteredItems.slice(0, mobileVisibleCount);
  }, [filteredItems, isMobile, mobileVisibleCount]);

  const handleFocusMarker = (markerKey: string) => {
    if (isMobile) {
      const idx = filteredItems.findIndex((it) => it.markerKey === markerKey);
      if (idx !== -1 && idx >= mobileVisibleCount) {
        setMobileVisibleCount(idx + 1);
      }
    }
    onFocusMarker(markerKey);
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-2xl border border-[#E2CBB3] bg-white p-4 shadow-xs sm:p-5" data-testid="route-poi-candidate-selection-section">
      {/* Header and counter */}
      <div className="flex shrink-0 flex-col">
        <div className="mb-4 flex shrink-0 items-center justify-between border-b border-[#E2CBB3]/60 pb-3">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-[#FCE1E7] text-[#BF315B] flex items-center justify-center shrink-0">
              <MapPin className="w-4 h-4 text-[#BF315B]" />
            </div>
            <div>
              <h3 id="route-poi-results-title" className="font-playfair text-lg sm:text-xl font-bold text-[#641C2C]">
                {response?.candidate_count ?? items.length} Địa điểm dọc đường đi của bạn
              </h3>
            </div>
          </div>
        </div>
      </div>

      {/* Search Input Bar (Warm Light style, Dark mode support, Mobile-friendly font size) */}
      {(state.status === 'success' || (state.status === 'empty' && items.length > 0)) && (
        <div className="mb-3 shrink-0" data-testid="route-poi-search-bar">
          <div className="relative flex items-center rounded-xl border border-[#E2CBB3] bg-[#FDFBF7] px-3 py-2 text-sm shadow-2xs transition-all focus-within:border-[#BF315B] focus-within:ring-2 focus-within:ring-[#BF315B]/20 dark:border-[#4A3240] dark:bg-[#1E1620]">
            <Search className="mr-2 h-4 w-4 shrink-0 text-[#A88B8E] dark:text-[#A8929A]" aria-hidden="true" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Tìm tên quán, món ăn, địa chỉ..."
              className="w-full bg-transparent text-base text-[#4D1F22] outline-none placeholder-[#A88B8E] sm:text-sm dark:text-[#FDEEEF] dark:placeholder-[#8C757F]"
              aria-label="Tìm kiếm địa điểm dọc đường đi"
            />
            {searchQuery.trim().length > 0 && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="ml-1 rounded-full p-1 text-[#A88B8E] transition-colors hover:bg-[#F2DFD7] hover:text-[#4D1F22] dark:hover:bg-[#342430] dark:hover:text-[#FDEEEF]"
                aria-label="Xóa nội dung tìm kiếm"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            )}
          </div>
          {searchQuery.trim().length > 0 && (
            <div className="mt-1.5 flex items-center justify-between px-1 text-xs font-medium text-[#7A5E61] dark:text-[#C7B2B6]">
              <span>Tìm thấy {filteredItems.length} địa điểm</span>
              {filteredItems.length !== items.length && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="text-[11px] text-[#BF315B] underline hover:text-[#982E3D]"
                >
                  Hiện tất cả ({items.length})
                </button>
              )}
            </div>
          )}
        </div>
      )}

      {state.status === 'loading' && (
        <div role="status" className="flex min-h-[180px] flex-col items-center justify-center rounded-2xl border border-[#E5D0CB] bg-[#FFF9F7] p-5 text-center">
          <Loader2 className="mb-3 h-6 w-6 animate-spin text-[#BF315B]" aria-hidden="true" />
          <p className="text-sm font-semibold text-[#4D1F22]">Đang tìm địa điểm dọc lộ trình…</p>
          <p className="mt-1 text-xs text-[#7A5E61]">Cung đường của bạn vẫn hiển thị trên bản đồ.</p>
        </div>
      )}

      {state.status === 'error' && (
        <div role="alert" className="flex min-h-[180px] flex-col items-start justify-center rounded-2xl border border-[#F4CBC6] bg-[#FDEEED] p-5">
          <AlertCircle className="mb-2 h-5 w-5 text-[#BF315B]" aria-hidden="true" />
          <p className="text-sm font-semibold text-[#4D1F22]">Không thể tìm địa điểm cho cung đường này.</p>
          <p className="mt-1 text-xs text-[#7A5E61]">{state.message}</p>
          <button
            type="button"
            onClick={onRetry}
            className="mt-3 inline-flex min-h-9 items-center gap-2 rounded-xl bg-[#BF315B] px-4 text-xs font-semibold text-white transition-colors hover:bg-[#982E3D] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#BF315B]/40"
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            Thử lại
          </button>
        </div>
      )}

      {state.status === 'empty' && (
        <div role="status" className="flex min-h-[180px] flex-col items-start justify-center rounded-2xl border border-[#E5D0CB] bg-[#FFF9F7] p-5">
          <MapPin className="mb-2 h-5 w-5 text-[#BF315B]" aria-hidden="true" />
          <p className="text-sm font-semibold text-[#4D1F22]">Không tìm thấy địa điểm phù hợp dọc cung đường này.</p>
          <p className="mt-1 text-xs leading-relaxed text-[#7A5E61]">
            Bạn có thể điều chỉnh điểm xuất phát, điểm đến hoặc sở thích để tìm kiếm lại.
          </p>
        </div>
      )}

      {state.status === 'success' && filteredItems.length === 0 && (
        <div role="status" className="flex min-h-[160px] flex-col items-center justify-center rounded-2xl border border-[#E2CBB3] bg-[#FFF9F7] p-5 text-center dark:border-[#523A4A] dark:bg-[#231A24]">
          <Search className="mb-2 h-5 w-5 text-[#BF315B]" aria-hidden="true" />
          <p className="text-sm font-semibold text-[#4D1F22] dark:text-[#FDEEEF]">
            Không tìm thấy địa điểm phù hợp với &quot;{searchQuery}&quot;
          </p>
          <p className="mt-1 text-xs text-[#7A5E61] dark:text-[#C7B2B6]">
            Thử tìm theo tên quán khác, loại món ăn hoặc quận lân cận.
          </p>
          <button
            type="button"
            onClick={() => setSearchQuery('')}
            className="mt-3 inline-flex min-h-9 items-center gap-1.5 rounded-xl bg-[#BF315B] px-3.5 text-xs font-semibold text-white transition-colors hover:bg-[#982E3D]"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
            Xóa tìm kiếm
          </button>
        </div>
      )}

      {state.status === 'success' && filteredItems.length > 0 && (
        <div
          className="min-h-0 min-w-0 flex-1 space-y-3 overflow-y-auto overscroll-contain pr-1 touch-pan-y"
          data-testid="route-poi-scroll-list"
          data-lenis-prevent-wheel
          tabIndex={0}
          aria-label="Places along your route list"
        >
          {displayedItems.map((item, index) => {
            const candidate = item.candidate;
            const reasons = getRoutePoiReasonLabels(candidate);
            const scoreSignals = getRoutePoiScoreSignals(candidate);
            const location = getCandidateLocation(candidate);
            const rawDistance = formatRoutePoiDistance(candidate.distance_to_route_meters);
            const rawProgress = formatRoutePoiProgress(candidate.route_progress);
            const distance = localizeDistance(rawDistance);
            const progress = localizeProgress(rawProgress);
            const price = formatRoutePoiPrice(candidate);
            const rating = isValidRating(candidate.community_stars) ? candidate.community_stars : null;
            const reviewCount = isValidReviewCount(candidate.review_count) ? candidate.review_count : null;
            const isSelected = item.selectionId !== null && selectedIds.has(item.selectionId);
            const catColors = getCategoryColor(candidate.category);
            const localizedCat = localizeCategory(candidate.category);

            return (
              <article
                key={item.key}
                data-testid="route-poi-candidate-card"
                ref={(element) => {
                  if (cardRefs.current) {
                    if (element) cardRefs.current.set(item.key, element);
                    else cardRefs.current.delete(item.key);
                  }
                }}
                onClick={() => handleFocusMarker(item.markerKey)}
                className={`min-w-0 cursor-pointer rounded-2xl border p-3.5 sm:p-4 transition-all ${
                  isSelected
                    ? 'border-[#BF315B] bg-[#FCE1E7] ring-2 ring-[#BF315B]/20 shadow-xs'
                    : 'border-[#E2CBB3] bg-[#FBF0E1] hover:bg-[#F3E3CD] hover:border-[#D5BCB7] hover:shadow-xs'
                }`}
              >
                <div className="flex min-w-0 items-start justify-between gap-3">
                  <div className="flex min-w-0 items-start gap-2.5 sm:gap-3 flex-1">
                    <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-bold shadow-2xs ${
                      isSelected || index === 0 ? 'bg-[#BF315B] text-white' : 'bg-[#FFFDFB] border border-[#E2CBB3] text-[#641C2C]'
                    }`}>
                      {item.rank}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h4 className="min-w-0 break-words font-bold text-[#641C2C] text-sm sm:text-base leading-snug">
                          {getCandidateName(candidate)}
                        </h4>
                        {index === 0 && (
                          <span className="rounded-full bg-[#FCE1E7] border border-[#F4CBC6] px-2 py-0.5 text-[10px] font-bold text-[#BF315B]">
                            Hàng đầu
                          </span>
                        )}
                      </div>
                      {localizedCat && (
                        <div className="mt-1 flex items-center gap-1.5">
                          <span className={`inline-flex items-center rounded-md px-2 py-0.5 text-[11px] font-medium border ${catColors.bg} ${catColors.text} ${catColors.border}`}>
                            {localizedCat}
                          </span>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Desktop Selection Action Button (Hidden on mobile < sm) */}
                  <div className="hidden sm:block shrink-0">
                    <button
                      type="button"
                      disabled={!item.selectionId}
                      aria-pressed={isSelected}
                      aria-label={`${isSelected ? 'Bỏ' : 'Thêm'} ${getCandidateName(candidate)} ${isSelected ? 'khỏi' : 'vào'} hành trình`}
                      onClick={(e) => {
                        e.stopPropagation();
                        if (item.selectionId) onCardToggle(item.selectionId, item.markerKey);
                      }}
                      className={`inline-flex min-h-8 items-center gap-1.5 rounded-full px-3.5 py-1 text-xs font-bold transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#BF315B]/40 disabled:cursor-not-allowed disabled:opacity-50 ${
                        isSelected
                          ? 'bg-[#BF315B] text-white shadow-xs hover:bg-[#982E3D]'
                          : 'border border-[#BF315B] bg-white text-[#BF315B] hover:bg-[#FCE1E7]'
                      }`}
                    >
                      {isSelected ? (
                        <>
                          <Check className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Đã thêm · Bỏ</span>
                        </>
                      ) : (
                        <>
                          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Thêm vào hành trình</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>

                {(rating !== null || reviewCount !== null || price) && (
                  <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
                    {rating !== null && (
                      <span className="inline-flex items-center gap-1">
                        <Star className="h-3.5 w-3.5 fill-[#D97706] text-[#D97706]" aria-hidden="true" />
                        <span className="font-bold text-[#D97706]">{rating.toFixed(1)}/5</span>
                        {reviewCount !== null && <span className="text-[#3F3030]">({reviewCount} đánh giá)</span>}
                      </span>
                    )}
                    {rating === null && reviewCount !== null && (
                      <span className="text-[#3F3030]">{reviewCount} đánh giá</span>
                    )}
                    {price && (
                      <span className="inline-flex items-center gap-1 font-semibold text-[#641C2C]">
                        <DollarSign className="h-3.5 w-3.5 text-[#641C2C]" aria-hidden="true" />
                        {price}
                      </span>
                    )}
                  </div>
                )}

                {location && (
                  <p className="mt-1.5 break-words text-xs text-[#3F3030]">
                    <MapPin className="mr-1 inline h-3.5 w-3.5 text-[#BF315B]" aria-hidden="true" />
                    {location}
                  </p>
                )}

                {(distance || progress || candidate.opening_hours?.trim()) && (
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {distance && (
                      <span className="rounded-full border border-[#E2CBB3] bg-[#FFFDFB] px-2.5 py-0.5 text-[11px] text-[#3F3030] font-medium shadow-2xs">
                        {distance}
                      </span>
                    )}
                    {progress && (
                      <span className="rounded-full border border-[#E2CBB3] bg-[#FFFDFB] px-2.5 py-0.5 text-[11px] text-[#3F3030] font-medium shadow-2xs">
                        {progress}
                      </span>
                    )}
                    {candidate.opening_hours?.trim() && (
                      <span className="inline-flex items-center gap-1 rounded-full border border-[#CDE4C5] bg-[#E5F2DF] px-2.5 py-0.5 text-[11px] text-[#246B32] font-medium">
                        <Clock3 className="h-3 w-3" aria-hidden="true" />
                        {candidate.opening_hours.trim()}
                      </span>
                    )}
                  </div>
                )}

                {scoreSignals.length > 0 && (
                  <details className="mt-2.5 border-t border-[#E2CBB3]/70 pt-2">
                    <summary className="cursor-pointer text-[11px] font-bold text-[#641C2C] hover:underline focus-visible:outline-none">
                      Chi tiết điểm xếp hạng
                    </summary>
                    <div className="mt-2 space-y-2">
                      {reasons.length > 0 && (
                        <div className="flex flex-wrap gap-1">
                          {reasons.filter(r => r !== 'Place details are available').map((reason: string) => (
                            <span key={reason} className="rounded-full bg-[#FFFDFB] border border-[#E2CBB3] px-2 py-0.5 text-[10px] font-medium text-[#641C2C]">
                              {localizeReason(reason)}
                            </span>
                          ))}
                        </div>
                      )}
                      <dl className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                        {scoreSignals.map((signal: { key: string; label: string; value: number | null }) => (
                          <div key={signal.key} className="flex items-center justify-between gap-2 text-[10px] text-[#3F3030]">
                            <dt>{localizeScoreLabel(signal.key, signal.label)}</dt>
                            <dd className="font-bold text-[#641C2C]">
                              {signal.value === null ? 'Không có' : `${Math.round(signal.value * 100)}%`}
                            </dd>
                          </div>
                        ))}
                      </dl>
                    </div>
                  </details>
                )}

                {/* Mobile Selection Action Button (Full-width, touch-friendly, hidden on desktop sm:) */}
                <div className="mt-3 block sm:hidden border-t border-[#E2CBB3]/60 pt-2.5 dark:border-[#4A3240]/60">
                  <button
                    type="button"
                    disabled={!item.selectionId}
                    aria-pressed={isSelected}
                    aria-label={`${isSelected ? 'Bỏ' : 'Thêm'} ${getCandidateName(candidate)} ${isSelected ? 'khỏi' : 'vào'} hành trình`}
                    onClick={(e) => {
                      e.stopPropagation();
                      if (item.selectionId) onCardToggle(item.selectionId, item.markerKey);
                    }}
                    className={`flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl px-4 py-2 text-sm font-bold shadow-2xs transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#BF315B]/40 disabled:cursor-not-allowed disabled:opacity-50 active:scale-[0.98] ${
                      isSelected
                        ? 'bg-[#BF315B] text-white hover:bg-[#982E3D]'
                        : 'border border-[#BF315B] bg-white text-[#BF315B] hover:bg-[#FCE1E7] dark:bg-[#251D22]'
                    }`}
                  >
                    {isSelected ? (
                      <>
                        <Check className="h-4 w-4" aria-hidden="true" />
                        <span>Đã thêm · Bỏ khỏi hành trình</span>
                      </>
                    ) : (
                      <>
                        <Plus className="h-4 w-4" aria-hidden="true" />
                        <span>Thêm vào hành trình</span>
                      </>
                    )}
                  </button>
                </div>
              </article>
            );
          })}

          {/* Collapsible Pagination controls for Mobile */}
          {isMobile && filteredItems.length > INITIAL_MOBILE_COUNT && (
            <div
              data-testid="route-poi-mobile-collapse-controls"
              className="mt-3 flex flex-col items-center gap-2 rounded-xl border border-[#E2CBB3]/70 bg-[#FDFBF7] p-3 text-xs dark:border-[#4A3240] dark:bg-[#1E1620]"
            >
              <div className="flex w-full items-center justify-between font-medium text-[#7A5E61] dark:text-[#C7B2B6]">
                <span>
                  Đang xem <strong className="font-bold text-[#641C2C] dark:text-[#FDEEEF]">{displayedItems.length}</strong> / {filteredItems.length} địa điểm
                </span>
                {searchQuery.trim().length > 0 && (
                  <span className="text-[11px] font-semibold text-[#BF315B]">(theo từ khóa tìm kiếm)</span>
                )}
              </div>

              <div className="flex w-full items-center gap-2 pt-1">
                {displayedItems.length < filteredItems.length && (
                  <button
                    type="button"
                    data-testid="route-poi-see-more-button"
                    onClick={() => setMobileVisibleCount((prev) => Math.min(prev + MOBILE_PAGE_STEP, filteredItems.length))}
                    className="flex flex-1 min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-[#BF315B] px-3.5 py-2 text-xs font-bold text-white shadow-2xs transition-all hover:bg-[#982E3D] active:scale-[0.98] cursor-pointer"
                  >
                    <ChevronDown className="h-4 w-4" aria-hidden="true" />
                    <span>Xem thêm (+{Math.min(MOBILE_PAGE_STEP, filteredItems.length - displayedItems.length)} địa điểm)</span>
                  </button>
                )}

                {displayedItems.length > INITIAL_MOBILE_COUNT && (
                  <button
                    type="button"
                    data-testid="route-poi-collapse-button"
                    onClick={() => {
                      setMobileVisibleCount(INITIAL_MOBILE_COUNT);
                      const listEl = document.querySelector('[data-testid="route-poi-scroll-list"]');
                      if (listEl) listEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
                    }}
                    className={`flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-[#E2CBB3] bg-white px-3.5 py-2 text-xs font-bold text-[#641C2C] shadow-2xs transition-all hover:bg-[#FCE1E7] active:scale-[0.98] cursor-pointer dark:border-[#4A3240] dark:bg-[#251D22] dark:text-[#FDEEEF] ${
                      displayedItems.length >= filteredItems.length ? 'w-full' : 'shrink-0'
                    }`}
                  >
                    <ChevronUp className="h-4 w-4" aria-hidden="true" />
                    <span>Thu gọn (về {INITIAL_MOBILE_COUNT})</span>
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
