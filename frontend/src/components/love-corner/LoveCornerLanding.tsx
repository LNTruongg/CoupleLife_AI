import React from 'react';

interface LoveCornerLandingProps {
  onSelectTarot: () => void;
  onSelectNumerology: () => void;
  onSelectCareerTarot: () => void;
}

export const LoveCornerLanding: React.FC<LoveCornerLandingProps> = ({
  onSelectTarot,
  onSelectNumerology,
  onSelectCareerTarot
}) => {
  return (
    <div className="space-y-8 sm:space-y-12 animate-fadeIn relative pb-12">
      {/* SECTION 1 — HERO BANNER */}
      <section className="relative rounded-2xl sm:rounded-3xl overflow-hidden border border-[#EBDAD7] dark:border-[#3A2A2D] bg-[#FAF7F2] dark:bg-[#1D1718] shadow-[0_4px_20px_rgba(77,31,34,0.04)]">
        {/* Background Image: Skyline Sài Gòn hoàng hôn & Hoa giấy hồng */}
        <div className="absolute inset-0 z-0">
          <img
            src="/picture/love-corner/hero-banner-clean.jpg"
            alt="Skyline Sài Gòn và hoa giấy hoàng hôn"
            className="w-full h-full object-cover object-center opacity-90 dark:opacity-40"
          />
          {/* Subtle soft gradient overlay */}
          <div className="absolute inset-0 bg-gradient-to-r from-[#FAF7F2]/90 via-[#FAF7F2]/60 to-transparent dark:from-[#161112]/95 dark:via-[#161112]/75 dark:to-[#161112]/40" />
        </div>

        {/* Content Overlay */}
        <div className="relative z-10 px-6 sm:px-12 py-10 sm:py-16 flex flex-col justify-center min-h-[160px] sm:min-h-[200px]">
          <div className="max-w-xl text-left">
            <h1 className="font-serif italic text-3xl sm:text-5xl text-[#7D2529] dark:text-[#FAF2F0] font-normal tracking-tight">
              Tarot & Thần Số Học
            </h1>
            <p className="text-xs sm:text-base text-[#4A3B39] dark:text-[#D1C2C4] font-sans mt-2 sm:mt-3 leading-relaxed">
              Khám phá bản thân, thấu hiểu tình cảm và định hướng sự nghiệp
            </p>
          </div>
        </div>
      </section>

      {/* SECTION 2 — BA CARD TRỌNG TÂM (Desktop 3 cột, Mobile dọc) */}
      <section className="grid grid-cols-1 md:grid-cols-3 gap-6 lg:gap-8">
        {/* CARD 1 — TAROT TÌNH YÊU */}
        <div className="bg-[#FFFFFF] dark:bg-[#251D1E] rounded-3xl p-5 sm:p-7 border border-[#EBDAD7] dark:border-[#3A2A2D] shadow-[0_4px_25px_rgba(77,31,34,0.06)] hover:shadow-[0_8px_35px_rgba(77,31,34,0.12)] transition-all duration-300 flex flex-col justify-between group">
          <div className="space-y-5">
            {/* Ảnh Tarot Rider-Waite The Sun */}
            <div className="relative w-full h-[180px] sm:h-[200px] rounded-2xl overflow-hidden bg-[#FAF7F2] dark:bg-[#1C1617]">
              <img
                src="/picture/love-corner/tarot-card-cover.jpg"
                alt="Bộ bài Tarot Tình Yêu"
                className="w-full h-full object-cover group-hover:scale-103 transition-transform duration-500 ease-out"
                loading="eager"
              />
            </div>

            {/* Content Text */}
            <div className="text-center space-y-2 px-2">
              <h2 className="font-serif text-2xl sm:text-[26px] text-[#7D2529] dark:text-[#FAF2F0] font-bold">
                Tarot Tình Yêu
              </h2>
              <p className="text-xs sm:text-sm text-[#7A5E61] dark:text-[#B59A9C] leading-relaxed max-w-sm mx-auto">
                Rút một lá bài và nhận thông điệp sâu lắng cho chuyện tình cảm
              </p>
            </div>
          </div>

          {/* Button Khám phá */}
          <div className="pt-6 text-center">
            <button
              onClick={onSelectTarot}
              className="bg-[#B84E53] hover:bg-[#7D2529] text-white text-xs sm:text-sm font-semibold tracking-wide px-8 py-2.5 sm:py-3 rounded-full shadow-xs hover:shadow-md transition-all duration-200 cursor-pointer active:scale-95 min-w-[140px]"
            >
              Khám phá
            </button>
          </div>
        </div>

        {/* CARD 2 — THẦN SỐ HỌC */}
        <div className="bg-[#FFFFFF] dark:bg-[#251D1E] rounded-3xl p-5 sm:p-7 border border-[#EBDAD7] dark:border-[#3A2A2D] shadow-[0_4px_25px_rgba(77,31,34,0.06)] hover:shadow-[0_8px_35px_rgba(77,31,34,0.12)] transition-all duration-300 flex flex-col justify-between group">
          <div className="space-y-5">
            {/* Ảnh Sổ tay số 9 thư pháp */}
            <div className="relative w-full h-[180px] sm:h-[200px] rounded-2xl overflow-hidden bg-[#FAF7F2] dark:bg-[#1C1617]">
              <img
                src="/picture/love-corner/numerology-card-cover.jpg"
                alt="Thần Số Học Pythagoras"
                className="w-full h-full object-cover group-hover:scale-103 transition-transform duration-500 ease-out"
                loading="eager"
              />
            </div>

            {/* Content Text */}
            <div className="text-center space-y-2 px-2">
              <h2 className="font-serif text-2xl sm:text-[26px] text-[#7D2529] dark:text-[#FAF2F0] font-bold">
                Thần Số Học
              </h2>
              <p className="text-xs sm:text-sm text-[#7A5E61] dark:text-[#B59A9C] leading-relaxed max-w-sm mx-auto">
                Khám phá con số chủ đạo và sự hòa hợp của hai người
              </p>
            </div>
          </div>

          {/* Button Tìm hiểu */}
          <div className="pt-6 text-center">
            <button
              onClick={onSelectNumerology}
              className="bg-[#B84E53] hover:bg-[#7D2529] text-white text-xs sm:text-sm font-semibold tracking-wide px-8 py-2.5 sm:py-3 rounded-full shadow-xs hover:shadow-md transition-all duration-200 cursor-pointer active:scale-95 min-w-[140px]"
            >
              Tìm hiểu
            </button>
          </div>
        </div>

        {/* CARD 3 — TAROT SỰ NGHIỆP (MỚI) */}
        <div className="bg-[#FFFFFF] dark:bg-[#201824] rounded-3xl p-5 sm:p-7 border border-[#E9DFF2] dark:border-[#3D2C4A] shadow-[0_4px_25px_rgba(107,70,193,0.08)] hover:shadow-[0_8px_35px_rgba(107,70,193,0.16)] transition-all duration-300 flex flex-col justify-between group">
          <div className="space-y-5">
            {/* Ảnh Tarot Sự Nghiệp Huyền Bí */}
            <div className="relative w-full h-[180px] sm:h-[200px] rounded-2xl overflow-hidden bg-[#FAF7FC] dark:bg-[#1A1220]">
              <img
                src="/picture/love-corner/career-tarot-cover.jpg"
                alt="Tarot Sự Nghiệp & Tài Chính"
                className="w-full h-full object-cover group-hover:scale-103 transition-transform duration-500 ease-out"
                loading="eager"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#2E1065]/60 via-transparent to-transparent pointer-events-none" />
              <span className="absolute bottom-2.5 left-3 px-2.5 py-0.5 rounded-full bg-[#6B46C1]/90 text-white text-[10px] font-bold uppercase tracking-wider shadow-xs">
                Mới · 78 Lá
              </span>
            </div>

            {/* Content Text */}
            <div className="text-center space-y-2 px-2">
              <h2 className="font-serif text-2xl sm:text-[26px] text-[#553C9A] dark:text-[#E9D8FD] font-bold">
                Tarot Sự Nghiệp
              </h2>
              <p className="text-xs sm:text-sm text-[#6B5B7B] dark:text-[#BCAEC9] leading-relaxed max-w-sm mx-auto">
                Định hướng công việc, giải mã cơ hội và phát triển sự nghiệp
              </p>
            </div>
          </div>

          {/* Button Khám phá Màu Tím */}
          <div className="pt-6 text-center">
            <button
              onClick={onSelectCareerTarot}
              className="bg-[#6B46C1] hover:bg-[#553C9A] text-white text-xs sm:text-sm font-semibold tracking-wide px-8 py-2.5 sm:py-3 rounded-full shadow-xs hover:shadow-md transition-all duration-200 cursor-pointer active:scale-95 min-w-[140px]"
            >
              Khám phá
            </button>
          </div>
        </div>
      </section>

      {/* Decorative Bougainvillea Accent at Bottom-Right */}
      <div className="hidden sm:block absolute -bottom-6 -right-6 pointer-events-none opacity-80 dark:opacity-30">
        <img
          src="/picture/love-corner/bottom-flower.jpg"
          alt=""
          className="w-28 sm:w-36 h-auto object-contain rounded-2xl"
          aria-hidden="true"
        />
      </div>
    </div>
  );
};
