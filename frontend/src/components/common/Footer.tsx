import React from 'react';

export const Footer: React.FC = () => {
  return (
    <footer className="bg-[#F9EEEB] dark:bg-[#161112] border-t border-[#EBDAD7] dark:border-[#2D2123] py-5 sm:py-6 text-xs text-[#7A5E61] dark:text-[#A89294] transition-colors">
      <div className="max-w-[1200px] mx-auto px-4 sm:px-6 flex flex-col sm:flex-row items-center justify-between gap-4">
        <div>
          <div className="flex items-center justify-center sm:justify-start gap-2 text-[#4D1F22] dark:text-[#FAF2F0] font-semibold tracking-wider uppercase font-sans text-xs">
            <span className="font-bold">Couple Assistant</span>
            <span className="text-[#B83E4D]">•</span>
            <span className="text-[#7A5E61] dark:text-[#A89294] font-normal">TP. Hồ Chí Minh</span>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-center sm:justify-end gap-x-6 gap-y-2 text-[#7A5E61] dark:text-[#A89294] font-medium uppercase tracking-wider text-[11px]">
          <a href="#hero" className="hover:text-[#B83E4D] dark:hover:text-[#FAF2F0] transition-colors py-1">Trang Chủ</a>
          <a href="#itinerary" className="hover:text-[#B83E4D] dark:hover:text-[#FAF2F0] transition-colors py-1">Lịch Trình Hẹn Hò</a>
          <a href="#privacy" className="hover:text-[#B83E4D] dark:hover:text-[#FAF2F0] transition-colors py-1">Quyền Riêng Tư</a>
        </div>
      </div>
    </footer>
  );
};
