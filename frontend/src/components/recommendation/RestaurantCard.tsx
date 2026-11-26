import React, { useState } from 'react';
import { Star, MapPin, DollarSign, Check, Plus, ChevronDown, ChevronUp, Compass, Heart } from 'lucide-react';
import { Restaurant, ReviewItem } from '../../types';

export interface RestaurantCardProps {
  restaurant: Restaurant;
  rank?: number;
  personAName?: string;
  personBName?: string;
  isInCart?: boolean;
  onToggleCart?: (restaurant: Restaurant, e: React.MouseEvent) => void;
  onChooseAsAnchor?: (restaurant: Restaurant) => void;
  isFavorite?: boolean;
  onToggleFavorite?: (restaurant: Restaurant, e: React.MouseEvent) => void;
  // Backward compatibility props
  isSelected?: boolean;
  onSelect?: (restaurant: Restaurant) => void;
  onChoose?: (restaurant: Restaurant) => void;
  onAddToItinerary?: (restaurant: Restaurant) => void;
}

/**
 * Trigger CSS Fly-to-Cart micro-interaction toward the cart badge.
 * Respects prefers-reduced-motion.
 */
export function triggerFlyAnimation(sourceElement: HTMLElement, targetSelector = '#selection-cart-button') {
  if (typeof window === 'undefined') return;
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  const target = document.querySelector(targetSelector);
  if (!target) return;

  const sourceRect = sourceElement.getBoundingClientRect();
  const targetRect = target.getBoundingClientRect();

  const ghost = document.createElement('div');
  ghost.innerText = '+1';
  ghost.style.position = 'fixed';
  ghost.style.zIndex = '99999';
  ghost.style.left = `${sourceRect.left + sourceRect.width / 2 - 14}px`;
  ghost.style.top = `${sourceRect.top + sourceRect.height / 2 - 14}px`;
  ghost.style.width = '28px';
  ghost.style.height = '28px';
  ghost.style.borderRadius = '50%';
  ghost.style.backgroundColor = '#B83E4D';
  ghost.style.color = '#FFFFFF';
  ghost.style.fontSize = '12px';
  ghost.style.fontWeight = '700';
  ghost.style.fontFamily = 'monospace';
  ghost.style.display = 'flex';
  ghost.style.alignItems = 'center';
  ghost.style.justifyContent = 'center';
  ghost.style.pointerEvents = 'none';
  ghost.style.boxShadow = '0 4px 14px rgba(184, 62, 77, 0.45)';
  ghost.style.transition = 'all 0.55s cubic-bezier(0.2, 0.8, 0.25, 1)';
  ghost.style.opacity = '1';
  ghost.style.transform = 'scale(1)';

  document.body.appendChild(ghost);

  requestAnimationFrame(() => {
    ghost.style.left = `${targetRect.left + targetRect.width / 2 - 14}px`;
    ghost.style.top = `${targetRect.top + targetRect.height / 2 - 14}px`;
    ghost.style.opacity = '0.2';
    ghost.style.transform = 'scale(0.4)';
  });

  setTimeout(() => {
    ghost.remove();
    // Subtle bounce on the cart badge target
    target.classList.add('scale-105');
    setTimeout(() => target.classList.remove('scale-105'), 200);
  }, 560);
}

/**
 * Trích xuất cấu trúc review sạch, loại bỏ tiền tố lặp tên/quận/giá,
 * tách riêng "Điểm nổi bật theo review" và trích dẫn "Một review viết: “...”" trung thực.
 */
function parseReviewExplanation(
  explanation?: string,
  highlightAspects?: string[],
  highlightReviews?: ReviewItem[],
  tags?: string[]
): {
  highlights: string[];
  quote: string | null;
  summaryText: string | null;
} {
  let highlights: string[] = [];
  if (highlightAspects && highlightAspects.length > 0) {
    highlights = highlightAspects;
  }

  let quote: string | null = null;
  let rawText = (explanation || '').trim();

  // 1. Trích dẫn câu quote nếu có định dạng: Trích từ đánh giá: “...” hoặc Một review viết: “...”
  const quoteMatch = rawText.match(/(?:Trích từ đánh giá|Một review viết):\s*[“"']([^”"']+)[”"']/i);
  if (quoteMatch && quoteMatch[1]) {
    quote = quoteMatch[1].trim();
    rawText = rawText.replace(quoteMatch[0], '').trim();
  } else if (highlightReviews && highlightReviews.length > 0 && highlightReviews[0].comment) {
    quote = highlightReviews[0].comment.trim();
  }

  // 2. Trích xuất "Điểm nổi bật theo review" từ chuỗi explanation nếu có
  const highlightsMatch = rawText.match(/Điểm nổi bật theo review:\s*([^.]+)\./i);
  if (highlightsMatch && highlightsMatch[1] && highlights.length === 0) {
    highlights = highlightsMatch[1]
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    rawText = rawText.replace(highlightsMatch[0], '').trim();
  }

  // 3. Dự phòng highlights từ tags nếu chưa có
  if (highlights.length === 0 && tags && tags.length > 0) {
    highlights = tags.slice(0, 3);
  }

  // 4. Loại bỏ các tiền tố trùng lặp ở đầu câu
  const cleanSummary = rawText
    .replace(/^[^:]{2,50}\([^)]+\):\s*[^.]*\.\s*/i, '')
    .replace(/^Lý do phù hợp:\s*/i, '')
    .replace(/^Quán hợp với hồ sơ của cả hai bạn\.\s*/i, '')
    .trim();

  return {
    highlights,
    quote,
    summaryText: cleanSummary || null
  };
}

export const RestaurantCard: React.FC<RestaurantCardProps> = ({
  restaurant,
  rank = 1,
  personAName = 'Bạn An',
  personBName = 'Bạn Bình',
  isInCart = false,
  onToggleCart,
  onChooseAsAnchor,
  isFavorite = false,
  onToggleFavorite,
  isSelected = false,
  onSelect,
  onChoose,
  onAddToItinerary
}) => {
  const [isExpanded, setIsExpanded] = useState(false);

  const formattedRank = rank < 10 ? `0${rank}` : `${rank}`;

  const { highlights, quote, summaryText } = parseReviewExplanation(
    restaurant.explanation,
    restaurant.highlight_aspects,
    restaurant.highlight_reviews,
    restaurant.tags
  );

  // Xử lý nút chính: Thêm vào giỏ / Đã chọn
  const handlePrimaryClick = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    if (onToggleCart) {
      if (!isInCart) {
        triggerFlyAnimation(e.currentTarget);
      }
      onToggleCart(restaurant, e);
    } else if (onChoose) {
      onChoose(restaurant);
    } else if (onAddToItinerary) {
      onAddToItinerary(restaurant);
    } else if (onSelect) {
      onSelect(restaurant);
    }
  };

  // Xử lý nút phụ: Lập lịch trình trọn gói từ quán này
  const handleAnchorClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (onChooseAsAnchor) {
      onChooseAsAnchor(restaurant);
    } else if (onChoose) {
      onChoose(restaurant);
    }
  };

  const activeInCart = isInCart || isSelected;

  return (
    <div
      className={`bg-white text-[#30282A] border transition-all duration-300 rounded-[20px] p-4 sm:p-5 lg:p-6 flex flex-col lg:flex-row items-start gap-4 sm:gap-5 lg:gap-6 group relative ${activeInCart
          ? 'border-[#B83E4D] ring-2 ring-[#B83E4D]/20 shadow-[0_8px_30px_rgba(184,62,77,0.12)] bg-[#FFF9F7]'
          : 'border-[#EBDAD7] hover:border-[#D9C4C0] shadow-[0_4px_20px_rgba(77,31,34,0.04)] hover:shadow-[0_8px_30px_rgba(77,31,34,0.08)]'
        }`}
    >
      {/* ========================================================= */}
      {/* CỘT 1 (DESKTOP): HẠNG THỨ TỰ (#01, #02...)                */}
      {/* ========================================================= */}
      <div className="hidden lg:flex flex-col items-center justify-start w-10 xl:w-12 shrink-0 pt-1">
        <span className="text-[10px] uppercase font-mono tracking-widest text-[#7A5E61]">
          HẠNG
        </span>
        <span className="font-playfair text-2xl xl:text-3xl font-bold text-[#B83E4D] tracking-tight mt-0.5">
          {formattedRank}
        </span>
      </div>

      {/* ========================================================= */}
      {/* CỘT 2: ẢNH 16:9 (ẢNH MINH HỌA MẶC ĐỊNH SÀI GÒN WARM LIGHT) */}
      {/* ========================================================= */}
      <div className="relative w-full lg:w-56 xl:w-64 aspect-[16/9] lg:aspect-[4/3] rounded-xl overflow-hidden shrink-0 border border-[#EBDAD7] shadow-xs bg-[#F9EEEB]">
        <img
          src="/picture/placeholder.png"
          alt={restaurant.name}
          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
        />
        <div className="lg:hidden absolute top-2 left-2 bg-[#B83E4D] text-white text-[10px] font-mono font-bold px-2.5 py-0.5 rounded-full shadow-xs">
          #{formattedRank}
        </div>
        <span className="absolute top-2 right-2 bg-white/90 backdrop-blur-xs text-[#4D1F22] text-[9px] font-mono tracking-wider uppercase px-2 py-0.5 rounded border border-[#EBDAD7] shadow-2xs">
          Ảnh minh họa
        </span>
      </div>

      {/* ========================================================= */}
      {/* CỘT 3: THÔNG TIN QUÁN & HÀNH ĐỘNG                         */}
      {/* ========================================================= */}
      <div className="flex-1 min-w-0 w-full flex flex-col justify-between self-stretch">
        <div>
          {/* Header row: Loại hình + Nút yêu thích + Trạng thái giỏ */}
          <div className="flex items-center justify-between gap-2 mb-2">
            <span className="text-[10px] font-mono tracking-wider uppercase bg-[#F9EEEB] text-[#B83E4D] px-2.5 py-0.5 rounded-full border border-[#EBDAD7] font-semibold">
              {restaurant.category || 'Ẩm thực'}
            </span>

            <div className="flex items-center gap-2">
              {onToggleFavorite && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onToggleFavorite(restaurant, e);
                  }}
                  title={isFavorite ? 'Bỏ lưu yêu thích' : 'Lưu vào danh sách yêu thích'}
                  aria-label={isFavorite ? 'Bỏ lưu yêu thích' : 'Lưu vào danh sách yêu thích'}
                  className={`p-1.5 rounded-full border transition-all cursor-pointer ${
                    isFavorite
                      ? 'bg-[#FDEEED] border-[#B83E4D] text-[#B83E4D]'
                      : 'bg-white hover:bg-[#FFF9F7] border-[#EBDAD7] hover:border-[#B83E4D] text-[#9C8B8E] hover:text-[#B83E4D]'
                  }`}
                >
                  <Heart className={`w-3.5 h-3.5 ${isFavorite ? 'fill-[#B83E4D] text-[#B83E4D]' : ''}`} />
                </button>
              )}

              {activeInCart && (
                <span className="text-[10px] font-mono tracking-wider uppercase bg-[#B83E4D] text-white px-2.5 py-0.5 rounded-full font-bold shadow-xs flex items-center gap-1">
                  <Check className="w-3 h-3 text-white" />
                  <span>ĐÃ CHỌN</span>
                </span>
              )}
            </div>
          </div>

          {/* Tên quán */}
          <h3 className="font-playfair text-xl sm:text-2xl text-[#4D1F22] font-bold tracking-tight mb-2 line-clamp-1">
            {restaurant.name}
          </h3>

          {/* Dòng thông tin: Giá, Quận, Đánh giá */}
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-[#7A5E61] mb-2.5">
            <span className="flex items-center gap-1 font-mono text-[#30282A] font-semibold">
              <DollarSign className="w-3.5 h-3.5 text-[#B83E4D] shrink-0" />
              <span>
                {restaurant.price_text ||
                  (restaurant.price_min
                    ? `~${restaurant.price_min.toLocaleString('vi-VN')} đ/người`
                    : 'Chưa rõ giá')}
              </span>
            </span>

            <span className="flex items-center gap-1">
              <MapPin className="w-3.5 h-3.5 text-[#B83E4D] shrink-0" />
              <span>{restaurant.district}</span>
            </span>

            {/* Đánh giá cộng đồng */}
            <div className="flex items-center gap-1">
              {restaurant.community_stars ? (
                <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#30282A]">
                  <Star className="w-3.5 h-3.5 fill-[#D4A359] text-[#D4A359] shrink-0" />
                  <span className="font-bold text-[#D4A359]">
                    {restaurant.community_stars.toFixed(1)}/5
                  </span>
                  {restaurant.review_count > 0 && (
                    <span className="text-[#7A5E61]">({restaurant.review_count} đánh giá)</span>
                  )}
                </span>
              ) : (
                <span className="text-[11px] text-[#7A5E61] italic">
                  Chưa có đánh giá
                </span>
              )}
            </div>
          </div>

          {/* Địa chỉ chi tiết */}
          {restaurant.address && (
            <p className="text-[11px] text-[#7A5E61] mb-3 truncate">
              <span className="text-[#4D1F22] font-medium">Địa chỉ: </span>
              {restaurant.address}
            </p>
          )}

          {/* Trích đoạn đánh giá hoặc điểm nổi bật */}
          {(highlights.length > 0 || quote || summaryText) && (
            <div className="bg-[#FFF9F7] border border-[#F4E4E1] rounded-xl p-2.5 sm:p-3 text-xs text-[#523A3C] leading-relaxed mb-4">
              {highlights.length > 0 && (
                <div className="mb-1 text-[11px]">
                  <span className="font-semibold text-[#4D1F22] mr-1">Điểm nổi bật:</span>
                  <span className="text-[#7A5E61]">{highlights.join(' • ')}</span>
                </div>
              )}

              {quote ? (
                <div className="relative">
                  <div
                    className={`italic text-[11px] sm:text-xs text-[#523A3C] ${!isExpanded ? 'line-clamp-2' : ''
                      }`}
                  >
                    <span className="font-semibold not-italic text-[#B83E4D] mr-1">
                      Đánh giá:
                    </span>
                    “{quote}”
                  </div>
                  {quote.length > 100 && (
                    <button
                      type="button"
                      onClick={() => setIsExpanded(!isExpanded)}
                      className="mt-1 text-[11px] font-medium text-[#B83E4D] hover:text-[#982E3D] inline-flex items-center gap-0.5 cursor-pointer"
                    >
                      <span>{isExpanded ? 'Thu gọn' : 'Xem thêm'}</span>
                      {isExpanded ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
                    </button>
                  )}
                </div>
              ) : summaryText ? (
                <p className="text-[11px] sm:text-xs text-[#7A5E61]">{summaryText}</p>
              ) : null}
            </div>
          )}
        </div>

        {/* Thanh nút hành động (Bố trí cân đối ở chân thẻ) */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 pt-3 border-t border-[#EBDAD7] mt-auto">
          {/* Nút phụ: Lập lịch trình */}
          {onChooseAsAnchor ? (
            <button
              type="button"
              onClick={handleAnchorClick}
              className="text-xs text-[#7A5E61] hover:text-[#B83E4D] transition-colors py-1.5 flex items-center gap-1.5 cursor-pointer order-2 sm:order-1 font-medium"
            >
              <Compass className="w-3.5 h-3.5 text-[#B83E4D]" />
              <span>Lập lịch trình từ quán này →</span>
            </button>
          ) : (
            <div className="order-2 sm:order-1" />
          )}

          {/* Nút chính: Thêm vào giỏ / Đã chọn */}
          <button
            type="button"
            data-testid="toggle-cart-button"
            onClick={handlePrimaryClick}
            className={`text-xs font-semibold uppercase tracking-wider py-2.5 px-5 rounded-xl transition-all duration-200 cursor-pointer flex items-center justify-center gap-2 order-1 sm:order-2 ${activeInCart
                ? 'bg-[#FDEEED] hover:bg-[#F9DDDA] text-[#B83E4D] border border-[#B83E4D] shadow-xs'
                : 'bg-[#B83E4D] hover:bg-[#982E3D] active:scale-[0.98] text-white shadow-xs'
              }`}
          >
            {activeInCart ? (
              <>
                <Check className="w-3.5 h-3.5 text-[#B83E4D]" />
                <span>✓ Đã chọn (Bỏ chọn)</span>
              </>
            ) : (
              <>
                <Plus className="w-3.5 h-3.5 text-white" />
                <span>+ Thêm vào giỏ</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
};
