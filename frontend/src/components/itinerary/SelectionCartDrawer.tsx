import React, { useEffect } from 'react';
import { X, Trash2, Heart, ArrowRight, Compass, Star } from 'lucide-react';
import { Restaurant } from '../../types';

interface SelectionCartDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  selectedVenues: Restaurant[];
  onRemoveVenue: (restaurantId: string) => void;
  onConfirmMap: () => void;
}

export const SelectionCartDrawer: React.FC<SelectionCartDrawerProps> = ({
  isOpen,
  onClose,
  selectedVenues,
  onRemoveVenue,
  onConfirmMap,
}) => {
  // Khóa cuộn trang khi drawer mở
  useEffect(() => {
    if (isOpen) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }
    return () => {
      document.body.style.overflow = '';
    };
  }, [isOpen]);

  if (!isOpen) return null;

  // Tính tổng dự toán chi phí ước tính 2 người (chỉ tính quán có dữ liệu giá hợp lệ)
  const venuesWithPrice = selectedVenues.filter((v) => v.price_min != null || v.price_max != null);
  const totalCost = venuesWithPrice.reduce((sum, v) => {
    const minP = v.price_min ?? 150000;
    const maxP = v.price_max ?? minP;
    return sum + (minP + maxP); // 2 người
  }, 0);

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      {/* Backdrop mờ ấm áp */}
      <div
        className="fixed inset-0 bg-[#4D1F22]/30 backdrop-blur-xs transition-opacity duration-300"
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Slide-over Drawer Panel */}
      <aside className="relative z-10 w-full sm:max-w-[420px] md:max-w-[440px] bg-[#FFF9F7] border-l border-[#EBDAD7] h-full shadow-[-10px_0_30px_rgba(77,31,34,0.08)] flex flex-col justify-between text-[#30282A] animate-in slide-in-from-right duration-300 overflow-hidden">
        {/* Hình nền mờ Chợ Bến Thành watermark ở đáy Drawer */}
        <div
          className="absolute inset-0 pointer-events-none bg-no-repeat bg-bottom bg-contain opacity-10"
          style={{ backgroundImage: "url('/picture/benthanh-watermark.png')" }}
          aria-hidden="true"
        />

        {/* ========================================================= */}
        {/* HEADER DRAWER                                             */}
        {/* ========================================================= */}
        <div className="p-5 sm:p-6 border-b border-[#EBDAD7] bg-[#FFF9F7]/95 backdrop-blur-sm flex items-center justify-between shrink-0 relative z-10">
          <div className="flex items-center gap-2.5">
            <Heart className="w-4 h-4 fill-[#B83E4D] text-[#B83E4D] shrink-0" />
            <h2 className="font-playfair text-xl sm:text-2xl font-bold tracking-tight text-[#4D1F22]">
              Địa Điểm Đã Chọn
            </h2>
            <span className="font-mono text-xs font-bold text-[#B83E4D] bg-[#FDEEED] border border-[#F4CBC6] px-2.5 py-0.5 rounded-full">
              {selectedVenues.length}/3
            </span>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-lg border border-[#EBDAD7] bg-white hover:border-[#B83E4D] text-[#7A5E61] hover:text-[#4D1F22] flex items-center justify-center transition-colors cursor-pointer shadow-2xs"
            aria-label="Đóng giỏ lựa chọn"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* ========================================================= */}
        {/* NỘI DUNG DANH SÁCH QUÁN TRONG GIỎ                         */}
        {/* ========================================================= */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-3 relative z-10">
          {selectedVenues.length === 0 ? (
            <div className="h-full min-h-[340px] flex flex-col items-center justify-center text-center p-6 my-auto space-y-4">
              <div className="relative w-28 h-28 rounded-full bg-[#FAF3F0] border border-[#EBDAD7] flex items-center justify-center overflow-hidden shadow-xs">
                <div
                  className="absolute inset-0 bg-contain bg-center bg-no-repeat opacity-40"
                  style={{ backgroundImage: "url('/picture/benthanh-watermark.png')" }}
                />
                <div className="relative w-11 h-11 rounded-full bg-white/95 border border-[#F4CBC6] flex items-center justify-center text-[#B83E4D] shadow-xs">
                  <Heart className="w-5 h-5 fill-[#B83E4D]" />
                </div>
              </div>

              <div>
                <p className="font-playfair text-xl font-bold text-[#4D1F22] mb-1">
                  Chưa có địa điểm nào
                </p>
                <p className="text-xs text-[#7A5E61] max-w-[260px] mx-auto leading-relaxed">
                  Chọn 1–3 quán ăn yêu thích để lưu lại và mở đường đi trên bản đồ.
                </p>
              </div>

              <button
                type="button"
                onClick={onClose}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full border border-[#B83E4D] bg-white text-[#B83E4D] hover:bg-[#FDEEED] active:scale-95 text-xs font-semibold tracking-wider transition-all cursor-pointer shadow-xs"
              >
                <Compass className="w-4 h-4 text-[#B83E4D]" />
                <span>Khám phá địa điểm</span>
              </button>
            </div>
          ) : (
            selectedVenues.map((venue, idx) => {
              const order = idx + 1;
              const hasPrice = venue.price_min != null;
              const coupleEst = hasPrice ? (venue.price_min! * 2).toLocaleString('vi-VN') : null;

              return (
                <div
                  key={venue.id}
                  className="bg-white border border-[#E5D0CB] hover:border-[#D9C2BD] rounded-xl p-3.5 flex items-center gap-3 transition-all duration-200 shadow-[0_2px_10px_rgba(77,31,34,0.04)] group"
                >
                  {/* Thumbnail quán kèm số thứ tự */}
                  <div className="relative w-14 h-14 sm:w-16 sm:h-16 rounded-lg overflow-hidden shrink-0 bg-[#F9EEEB] border border-[#EBDAD7]">
                    <img
                      src={venue.image_url || '/picture/placeholder.png'}
                      alt={venue.name}
                      onError={(e) => {
                        (e.target as HTMLImageElement).src = '/picture/placeholder.png';
                      }}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                    />
                    <div className="absolute top-1 left-1 w-5 h-5 rounded-full bg-[#B83E4D] text-white font-mono text-[10px] font-bold flex items-center justify-center shadow-xs">
                      {order}
                    </div>
                  </div>

                  {/* Thông tin quán */}
                  <div className="flex-1 min-w-0">
                    <div className="flex items-start justify-between gap-1.5">
                      <h3 className="font-playfair text-sm sm:text-[15px] font-bold text-[#4D1F22] truncate leading-tight">
                        {venue.name}
                      </h3>
                      <button
                        type="button"
                        onClick={() => onRemoveVenue(venue.id)}
                        className="text-[#7A5E61] hover:text-[#B83E4D] p-1 rounded transition-colors cursor-pointer shrink-0"
                        title="Bỏ quán này khỏi giỏ"
                        aria-label={`Xóa ${venue.name}`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    <p className="text-[11px] text-[#7A5E61] truncate mt-0.5">
                      {venue.address ? `${venue.address}, ` : ''}{venue.district}
                    </p>

                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 mt-1.5 text-[11px]">
                      {venue.community_stars != null ? (
                        <span className="inline-flex items-center gap-0.5 text-[#30282A] font-medium">
                          <Star className="w-3 h-3 fill-[#D4A359] text-[#D4A359]" />
                          <span className="font-bold text-[#D4A359]">{venue.community_stars.toFixed(1)}/5</span>
                          {venue.review_count > 0 && (
                            <span className="text-[#7A5E61] text-[10px]">({venue.review_count})</span>
                          )}
                        </span>
                      ) : (
                        <span className="text-[#7A5E61] italic text-[10px]">Chưa có đánh giá</span>
                      )}

                      <span className="text-[#EBDAD7]">•</span>

                      <span className="font-mono font-semibold text-[#4D1F22]">
                        {coupleEst ? `~${coupleEst} đ` : 'Chưa rõ giá'}
                      </span>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* ========================================================= */}
        {/* FOOTER DRAWER                                             */}
        {/* ========================================================= */}
        <div className="p-4 sm:p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom,0px))] border-t border-[#EBDAD7] bg-[#FFF9F7]/98 backdrop-blur-md space-y-3 shrink-0 relative z-10 shadow-[0_-4px_16px_rgba(77,31,34,0.03)]">
          {selectedVenues.length > 0 && (
            <div className="flex items-center justify-between text-xs">
              <span className="text-[#7A5E61] font-sans">
                Dự toán cả hai ({selectedVenues.length} quán):
              </span>
              <span className="font-mono text-base font-bold text-[#B83E4D]">
                {totalCost > 0 ? `~${totalCost.toLocaleString('vi-VN')} đ` : 'Tùy chọn theo thực đơn'}
              </span>
            </div>
          )}

          <button
            type="button"
            onClick={onConfirmMap}
            disabled={selectedVenues.length === 0}
            className="w-full py-3.5 px-4 bg-[#B83E4D] hover:bg-[#982E3D] active:scale-[0.98] disabled:bg-[#EBDAD7] disabled:text-[#7A5E61] disabled:cursor-not-allowed text-white font-bold text-xs uppercase tracking-wider rounded-xl shadow-md transition-all duration-200 cursor-pointer flex items-center justify-center gap-2"
          >
            <span>
              {selectedVenues.length > 0
                ? `Xác Nhận & Mở Bản Đồ (${selectedVenues.length} Quán)`
                : 'Chưa Chọn Quán Nào'}
            </span>
            {selectedVenues.length > 0 && <ArrowRight className="w-4 h-4" />}
          </button>
        </div>
      </aside>
    </div>
  );
};
