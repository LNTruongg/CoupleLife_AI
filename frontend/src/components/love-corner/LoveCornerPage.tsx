import React, { useState, useEffect } from 'react';
import { LoveCornerLanding } from './LoveCornerLanding';
import { TarotTab } from './TarotTab';
import { NumerologyTab } from './NumerologyTab';
import { CareerTarotTab } from './CareerTarotTab';
import { ChevronLeft } from 'lucide-react';

interface LoveCornerPageProps {
  onNavigateHome: () => void;
  onNavigateItinerary?: () => void;
}

export const LoveCornerPage: React.FC<LoveCornerPageProps> = () => {
  const [internalView, setInternalView] = useState<'landing' | 'tarot' | 'numerology' | 'career-tarot'>('landing');

  // Scroll to top when switching internal views
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [internalView]);

  // Đồng bộ màu nền toàn trang và body cho từng chế độ Tarot/Thần số học
  useEffect(() => {
    const updateBodyBg = () => {
      const isDark = document.documentElement.classList.contains('dark');
      if (internalView === 'career-tarot') {
        document.body.style.backgroundColor = '#100D18';
      } else if (internalView === 'tarot') {
        document.body.style.backgroundColor = isDark ? '#1F1418' : '#F3DFE6';
      } else if (internalView === 'numerology') {
        document.body.style.backgroundColor = isDark ? '#1E1611' : '#F8E3CC';
      } else {
        document.body.style.backgroundColor = '';
      }
    };

    updateBodyBg();
    const observer = new MutationObserver(updateBodyBg);
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });

    return () => {
      observer.disconnect();
      document.body.style.backgroundColor = '';
    };
  }, [internalView]);

  const isCareerTarot = internalView === 'career-tarot';
  const isLoveTarot = internalView === 'tarot';
  const isNumerology = internalView === 'numerology';

  const getContainerBg = () => {
    if (isCareerTarot) {
      return 'bg-[#100D18] text-[#F2E9DF]';
    }
    if (isLoveTarot) {
      return 'bg-[#F3DFE6] dark:bg-[#1F1418] text-[#4A1525] dark:text-[#FADCE6]';
    }
    if (isNumerology) {
      return 'bg-[#F8E3CC] dark:bg-[#1E1611] text-[#3D2210] dark:text-[#FAF2F0]';
    }
    return 'bg-[#FFF9F7] dark:bg-[#161112] text-[#332523] dark:text-[#FAF2F0]';
  };

  const getBackButtonClasses = () => {
    if (isCareerTarot) {
      return 'text-[#F2E9DF] hover:text-[#D4B77A] hover:bg-[#1C1428]';
    }
    if (isLoveTarot) {
      return 'text-[#9E2A3B] dark:text-[#F5D0D9] hover:text-[#A64260] dark:hover:text-[#FFF5F7] hover:bg-[#FFF5F7]/80 dark:hover:bg-[#2B1A20]';
    }
    if (isNumerology) {
      return 'text-[#9A4D16] dark:text-[#F5D2B8] hover:text-[#C47A32] dark:hover:text-[#FFF4E6] hover:bg-[#FFF4E6]/80 dark:hover:bg-[#291D15]';
    }
    return 'text-[#7D2529] dark:text-[#E8A598] hover:text-[#B84E53] dark:hover:text-[#FAF2F0] hover:bg-[#FAF7F2] dark:hover:bg-[#251D1E]';
  };

  const getChevronClasses = () => {
    if (isCareerTarot) return 'text-[#D4B77A]';
    if (isLoveTarot) return 'text-[#A64260] dark:text-[#F5D0D9]';
    if (isNumerology) return 'text-[#C47A32] dark:text-[#F5D2B8]';
    return '';
  };

  const getHeaderLabelClasses = () => {
    if (isCareerTarot) return 'text-[#B9AACB] font-semibold';
    if (isLoveTarot) return 'text-[#9E2A3B] dark:text-[#DEC0CD] font-semibold';
    if (isNumerology) return 'text-[#A47550] dark:text-[#E8C7A2] font-semibold';
    return 'text-[#7A5E61] dark:text-[#A89294]';
  };

  return (
    <div
      className={`min-h-screen pt-24 sm:pt-28 pb-16 px-4 sm:px-6 lg:px-8 transition-colors ${getContainerBg()}`}
    >
      <div className="max-w-[1140px] mx-auto space-y-6">
        {/* Back Navigation Button when inside Tarot, Numerology or Career Tarot view */}
        {internalView !== 'landing' && (
          <div className="flex items-center justify-between pb-2 animate-fadeIn">
            <button
              onClick={() => setInternalView('landing')}
              className={`inline-flex items-center gap-2 text-xs sm:text-sm font-medium py-2 px-3 -ml-3 rounded-lg transition-all cursor-pointer group ${getBackButtonClasses()}`}
              aria-label="Quay lại Tarot/Thần số học"
            >
              <ChevronLeft className={`w-4 h-4 group-hover:-translate-x-0.5 transition-transform ${getChevronClasses()}`} />
              <span>Quay lại Tarot/Thần số học</span>
            </button>

            <span
              className={`text-xs uppercase tracking-widest ${getHeaderLabelClasses()}`}
            >
              {internalView === 'tarot'
                ? 'Tarot Tình Yêu'
                : internalView === 'numerology'
                ? 'Thần Số Học Pythagoras'
                : 'Tarot Sự Nghiệp & Tài Chính'}
            </span>
          </div>
        )}

        {/* View Switcher Container */}
        {internalView === 'landing' && (
          <LoveCornerLanding
            onSelectTarot={() => setInternalView('tarot')}
            onSelectNumerology={() => setInternalView('numerology')}
            onSelectCareerTarot={() => setInternalView('career-tarot')}
          />
        )}

        {internalView === 'tarot' && (
          <TarotTab onBackToLanding={() => setInternalView('landing')} />
        )}

        {internalView === 'numerology' && (
          <NumerologyTab onBackToLanding={() => setInternalView('landing')} />
        )}

        {internalView === 'career-tarot' && (
          <CareerTarotTab onBackToLanding={() => setInternalView('landing')} />
        )}
      </div>
    </div>
  );
};

export default LoveCornerPage;
