import React, { useState } from 'react';
import { EntertainmentNotice } from './EntertainmentNotice';
import {
  TarotCard,
  TarotSpreadMode,
  TAROT_TOPICS,
  THREE_CARD_POSITIONS,
  CARD_COVER_IMAGE,
  getRandomTarotCards
} from './tarotData';
import { RotateCcw, ChevronRight } from 'lucide-react';

interface TarotTabProps {
  onBackToLanding: () => void;
}

export const TarotTab: React.FC<TarotTabProps> = () => {
  const [spreadMode, setSpreadMode] = useState<TarotSpreadMode>('single');
  const [selectedTopic, setSelectedTopic] = useState<string>('overview');
  const [drawnCards, setDrawnCards] = useState<TarotCard[]>([]);
  const [revealedCards, setRevealedCards] = useState<boolean[]>([]);
  const [isShuffling, setIsShuffling] = useState<boolean>(false);
  const [selectedCardDetail, setSelectedCardDetail] = useState<number | null>(null);

  const startDraw = () => {
    setIsShuffling(true);
    setSelectedCardDetail(null);
    setDrawnCards([]);
    setRevealedCards([]);

    // Brief smooth shuffle simulation
    setTimeout(() => {
      const count = spreadMode === 'single' ? 1 : 3;
      const cards = getRandomTarotCards(count);
      setDrawnCards(cards);
      setRevealedCards(new Array(count).fill(false));
      setIsShuffling(false);
    }, 450);
  };

  const handleRevealCard = (index: number) => {
    setRevealedCards((prev) => {
      const next = [...prev];
      next[index] = true;
      return next;
    });
    setSelectedCardDetail(index);
  };

  const handleRevealAll = () => {
    setRevealedCards(new Array(drawnCards.length).fill(true));
    if (selectedCardDetail === null) {
      setSelectedCardDetail(0);
    }
  };

  const allRevealed = drawnCards.length > 0 && revealedCards.every(Boolean);

  return (
    <div className="space-y-8 animate-fadeIn">
      {/* Control Panel: Mode & Topic Selector */}
      <div className="bg-[#FFF5F7] dark:bg-[#2B1A20] rounded-2xl p-5 sm:p-7 border border-[#DEC0CD] dark:border-[#4A2E38] shadow-[0_4px_20px_rgba(166,66,96,0.06)] space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-[#DEC0CD]/50 dark:border-[#4A2E38]">
          <div>
            <h2 className="font-serif text-xl sm:text-2xl text-[#9E2A3B] dark:text-[#F5D0D9] font-bold">
              Tarot Tình Yêu
            </h2>
            <p className="text-xs sm:text-sm text-[#824458] dark:text-[#DEC0CD] mt-0.5">
              Rút bài lắng nghe thông điệp và lời khuyên chân thành cho chuyện tình cảm
            </p>
          </div>

          {/* Mode Switcher: 1 Lá vs 3 Lá */}
          <div className="inline-flex p-1 bg-[#F3DFE6]/70 dark:bg-[#1F1418] rounded-full border border-[#DEC0CD] dark:border-[#4A2E38] self-start sm:self-auto">
            <button
              onClick={() => {
                setSpreadMode('single');
                setDrawnCards([]);
                setRevealedCards([]);
                setSelectedCardDetail(null);
              }}
              className={`px-4 py-1.5 rounded-full text-xs font-medium transition-all cursor-pointer ${
                spreadMode === 'single'
                  ? 'bg-[#A64260] text-white shadow-xs font-semibold'
                  : 'text-[#824458] dark:text-[#DEC0CD] hover:text-[#9E2A3B] dark:hover:text-[#FFF5F7]'
              }`}
            >
              1 Lá Bài (Ngày Hôm Nay)
            </button>
            <button
              onClick={() => {
                setSpreadMode('three');
                setDrawnCards([]);
                setRevealedCards([]);
                setSelectedCardDetail(null);
              }}
              className={`px-4 py-1.5 rounded-full text-xs font-medium transition-all cursor-pointer ${
                spreadMode === 'three'
                  ? 'bg-[#A64260] text-white shadow-xs font-semibold'
                  : 'text-[#824458] dark:text-[#DEC0CD] hover:text-[#9E2A3B] dark:hover:text-[#FFF5F7]'
              }`}
            >
              3 Lá Bài (Hành Trình Tình Cảm)
            </button>
          </div>
        </div>

        {/* Topics Row */}
        <div>
          <label className="block text-xs uppercase tracking-wider text-[#824458] dark:text-[#DEC0CD] font-semibold mb-2.5">
            Chủ đề bạn đang quan tâm:
          </label>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            {TAROT_TOPICS.map((topic) => (
              <button
                key={topic.id}
                onClick={() => setSelectedTopic(topic.id)}
                className={`p-3 rounded-xl text-left border transition-all cursor-pointer ${
                  selectedTopic === topic.id
                    ? 'bg-[#F3DFE6] dark:bg-[#3D1E28] border-[#A64260] text-[#9E2A3B] dark:text-[#F5D0D9] shadow-2xs font-medium'
                    : 'bg-[#FFF5F7] dark:bg-[#1F1418] border-[#DEC0CD] dark:border-[#4A2E38] text-[#4A1525] dark:text-[#FAF2F0] hover:border-[#A64260]'
                }`}
              >
                <div className="text-xs sm:text-sm font-semibold">{topic.label}</div>
                <div className="text-[11px] text-[#824458] dark:text-[#DEC0CD] line-clamp-1 mt-0.5">
                  {topic.subtitle}
                </div>
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Interactive Deck & Card Board */}
      <div className="bg-gradient-to-b from-[#FFF5F7] via-[#FFF5F7] to-[#F3DFE6]/80 dark:from-[#2B1A20] dark:via-[#25171D] dark:to-[#1F1418] rounded-3xl p-6 sm:p-10 border border-[#DEC0CD] dark:border-[#4A2E38] text-center min-h-[380px] flex flex-col items-center justify-center relative overflow-hidden shadow-[0_8px_30px_rgba(166,66,96,0.06)]">
        {drawnCards.length === 0 ? (
          /* Initial State: Deck Ready */
          <div className="space-y-6 max-w-md mx-auto py-8">
            <div className="relative w-36 h-56 mx-auto cursor-pointer group" onClick={startDraw}>
              {/* Stacked effect behind */}
              <div className="absolute inset-0 bg-[#A64260] rounded-xl transform -rotate-3 translate-x-1 translate-y-1 opacity-25" />
              <div className="absolute inset-0 bg-[#DEC0CD] rounded-xl transform rotate-2 -translate-x-1 -translate-y-1 opacity-40" />
              <div className="relative w-full h-full rounded-xl overflow-hidden shadow-[0_10px_25px_rgba(166,66,96,0.2)] border-2 border-[#DEC0CD] dark:border-[#4A2E38] group-hover:scale-105 group-hover:-translate-y-1 transition-all duration-300">
                <img
                  src={CARD_COVER_IMAGE}
                  alt="Mặt sau bộ bài Tarot"
                  className="w-full h-full object-cover"
                />
              </div>
            </div>

            <div className="space-y-2">
              <h3 className="font-serif text-lg sm:text-xl text-[#9E2A3B] dark:text-[#F5D0D9] font-bold">
                Bộ bài 22 Lá Ẩn Chính đã sẵn sàng
              </h3>
              <p className="text-xs sm:text-sm text-[#824458] dark:text-[#DEC0CD] max-w-sm mx-auto leading-relaxed">
                Hãy hít một hơi thở sâu, tập trung vào người bạn đang nghĩ tới hoặc cảm xúc tình cảm hiện tại, sau đó bấm rút bài.
              </p>
            </div>

            <button
              onClick={startDraw}
              disabled={isShuffling}
              className="bg-[#A64260] hover:bg-[#8E354F] text-white px-8 py-3 rounded-full text-xs sm:text-sm font-semibold uppercase tracking-wider shadow-md hover:shadow-lg transition-all cursor-pointer active:scale-95 disabled:opacity-50"
            >
              {isShuffling ? 'Đang xáo bài...' : `Rút ${spreadMode === 'single' ? '1 Lá Bài' : '3 Lá Bài'}`}
            </button>
          </div>
        ) : (
          /* Drawn Cards State */
          <div className="w-full space-y-8">
            <EntertainmentNotice theme="rose" />
            <div className="flex flex-col sm:flex-row items-center justify-between gap-3 text-left">
              <div>
                <span className="text-xs font-semibold uppercase tracking-widest text-[#A64260] dark:text-[#F5D0D9]">
                  {spreadMode === 'single' ? 'Trải Bài 1 Lá' : 'Trải Bài 3 Lá'}
                </span>
                <p className="text-xs text-[#824458] dark:text-[#DEC0CD] mt-0.5">
                  Bấm vào từng lá bài để lật mở thông điệp
                </p>
              </div>

              <div className="flex items-center gap-2">
                {!allRevealed && (
                  <button
                    onClick={handleRevealAll}
                    className="text-xs font-semibold text-[#A64260] dark:text-[#F5D0D9] hover:underline px-3 py-1.5 cursor-pointer"
                  >
                    Lật tất cả
                  </button>
                )}
                <button
                  onClick={startDraw}
                  className="inline-flex items-center gap-1.5 text-xs text-[#824458] dark:text-[#DEC0CD] hover:text-[#9E2A3B] dark:hover:text-[#FFF5F7] border border-[#DEC0CD] dark:border-[#4A2E38] bg-[#FFF5F7] dark:bg-[#2B1A20] px-3.5 py-1.5 rounded-full transition-colors cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Rút lại</span>
                </button>
              </div>
            </div>

            {/* Cards Display Grid */}
            <div
              className={`grid gap-6 sm:gap-8 justify-center items-center ${
                spreadMode === 'single' ? 'grid-cols-1 max-w-[240px] mx-auto' : 'grid-cols-1 sm:grid-cols-3 max-w-4xl mx-auto'
              }`}
            >
              {drawnCards.map((card, idx) => {
                const isRevealed = revealedCards[idx];
                const positionInfo = spreadMode === 'three' ? THREE_CARD_POSITIONS[idx] : null;
                const isSelected = selectedCardDetail === idx;

                return (
                  <div key={card.id} className="flex flex-col items-center space-y-3">
                    {positionInfo && (
                      <div className="text-center min-h-[40px]">
                        <span className="text-[11px] font-bold uppercase tracking-wider text-[#9E2A3B] dark:text-[#F5D0D9] block">
                          {positionInfo.title}
                        </span>
                        <span className="text-[10px] text-[#824458] dark:text-[#DEC0CD] block">
                          {positionInfo.subtitle}
                        </span>
                      </div>
                    )}

                    {/* Card container with 3D Flip */}
                    <div
                      onClick={() => {
                        if (!isRevealed) handleRevealCard(idx);
                        else setSelectedCardDetail(idx);
                      }}
                      className="w-48 sm:w-52 h-72 sm:h-80 perspective cursor-pointer group"
                      role="button"
                      tabIndex={0}
                      aria-label={`Lá bài ${idx + 1}: ${isRevealed ? card.name : 'Chưa lật'}`}
                    >
                      <div
                        className={`relative w-full h-full rounded-2xl transition-transform duration-700 transform-style-3d shadow-[0_8px_25px_rgba(166,66,96,0.14)] group-hover:shadow-[0_12px_30px_rgba(166,66,96,0.24)] ${
                          isSelected ? 'ring-2 ring-[#A64260] ring-offset-2' : ''
                        } ${isRevealed ? 'rotate-y-180' : ''}`}
                      >
                        {/* Back Face (Face down) */}
                        <div className="absolute inset-0 w-full h-full rounded-2xl overflow-hidden backface-hidden border-2 border-[#DEC0CD] dark:border-[#4A2E38]">
                          <img
                            src={CARD_COVER_IMAGE}
                            alt="Mặt sau bài"
                            className="w-full h-full object-cover"
                          />
                          <div className="absolute inset-0 bg-[#A64260]/10 group-hover:bg-transparent transition-colors" />
                          <div className="absolute bottom-3 inset-x-0 text-center">
                            <span className="bg-[#FFF5F7]/95 text-[#9E2A3B] text-[10px] font-bold uppercase tracking-wider px-2.5 py-1 rounded-full shadow-xs">
                              Bấm để lật
                            </span>
                          </div>
                        </div>

                        {/* Front Face (Revealed) */}
                        <div className="absolute inset-0 w-full h-full rounded-2xl overflow-hidden backface-hidden rotate-y-180 border-2 border-[#DEC0CD] dark:border-[#4A2E38] bg-[#FFF5F7] dark:bg-[#2B1A20] flex flex-col">
                          <div className="relative flex-1 overflow-hidden bg-[#F3DFE6]">
                            <img
                              src={card.image}
                              alt={card.name}
                              className="w-full h-full object-cover object-top"
                              loading="lazy"
                            />
                          </div>
                          <div className="p-2.5 bg-[#FFF5F7] dark:bg-[#2B1A20] border-t border-[#DEC0CD]/60 dark:border-[#4A2E38] text-center">
                            <span className="text-[10px] font-bold text-[#824458] dark:text-[#DEC0CD] block uppercase">
                              {card.romanNumeral} · {card.englishName}
                            </span>
                            <span className="text-sm font-serif font-bold text-[#9E2A3B] dark:text-[#F5D0D9] block truncate">
                              {card.name}
                            </span>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Detailed Interpretation of the Selected / Revealed Card */}
            {selectedCardDetail !== null && drawnCards[selectedCardDetail] && (
              <div className="bg-[#FFF5F7] dark:bg-[#2B1A20] rounded-2xl p-6 sm:p-8 border border-[#DEC0CD] dark:border-[#4A2E38] shadow-[0_6px_25px_rgba(166,66,96,0.06)] text-left space-y-6 max-w-3xl mx-auto mt-8 animate-fadeIn">
                <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-2 pb-4 border-b border-[#DEC0CD]/50 dark:border-[#4A2E38]">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-xs uppercase tracking-wider text-[#A64260] dark:text-[#F5D0D9] font-bold">
                        Lá số {drawnCards[selectedCardDetail].romanNumeral}
                      </span>
                      {spreadMode === 'three' && (
                        <span className="text-xs text-[#824458] dark:text-[#DEC0CD]">
                          • Vị trí: {THREE_CARD_POSITIONS[selectedCardDetail].title}
                        </span>
                      )}
                    </div>
                    <h3 className="font-serif text-2xl text-[#9E2A3B] dark:text-[#F5D0D9] font-bold mt-1">
                      {drawnCards[selectedCardDetail].name}{' '}
                      <span className="text-base text-[#824458] dark:text-[#DEC0CD] font-sans font-normal">
                        ({drawnCards[selectedCardDetail].englishName})
                      </span>
                    </h3>
                  </div>

                  <span className="text-xs text-[#824458] dark:text-[#DEC0CD] italic">
                    {drawnCards[selectedCardDetail].keywords}
                  </span>
                </div>

                {/* Love Meaning */}
                <div className="space-y-1.5">
                  <h4 className="text-xs uppercase tracking-wider font-bold text-[#9E2A3B] dark:text-[#F5D0D9]">
                    Thông điệp tình cảm
                  </h4>
                  <p className="text-sm text-[#4A1525] dark:text-[#FAF2F0] leading-relaxed">
                    {drawnCards[selectedCardDetail].loveMeaning}
                  </p>
                </div>

                {/* Practical Advice based on topic */}
                <div className="space-y-1.5">
                  <h4 className="text-xs uppercase tracking-wider font-bold text-[#9E2A3B] dark:text-[#F5D0D9]">
                    Lời khuyên thiết thực
                  </h4>
                  <p className="text-sm text-[#824458] dark:text-[#DEC0CD] leading-relaxed">
                    {selectedTopic === 'single'
                      ? drawnCards[selectedCardDetail].singleAdvice
                      : selectedTopic === 'couple'
                      ? drawnCards[selectedCardDetail].coupleAdvice
                      : drawnCards[selectedCardDetail].advice}
                  </p>
                </div>

                {/* Self-Reflection Question */}
                <div className="p-4 bg-[#F3DFE6]/60 dark:bg-[#1F1418] rounded-xl border-l-4 border-[#A64260] dark:border-[#F5D0D9]">
                  <p className="text-xs font-semibold text-[#9E2A3B] dark:text-[#F5D0D9] mb-1">
                    Câu hỏi tự chiêm nghiệm:
                  </p>
                  <p className="text-sm italic text-[#4A1525] dark:text-[#FAF2F0]">
                    "{drawnCards[selectedCardDetail].question}"
                  </p>
                </div>

                {/* Switch between cards if in 3-card spread */}
                {spreadMode === 'three' && (
                  <div className="flex items-center justify-between pt-3 border-t border-[#DEC0CD]/50 dark:border-[#4A2E38]">
                    <span className="text-xs text-[#824458] dark:text-[#DEC0CD]">
                      Xem thông điệp các lá khác:
                    </span>
                    <div className="flex gap-2">
                      {drawnCards.map((c, i) => (
                        <button
                          key={c.id}
                          onClick={() => setSelectedCardDetail(i)}
                          className={`text-xs px-3 py-1 rounded-full border transition-colors cursor-pointer ${
                            selectedCardDetail === i
                              ? 'bg-[#A64260] text-white border-[#A64260]'
                              : 'bg-[#FFF5F7] dark:bg-[#2B1A20] text-[#824458] dark:text-[#DEC0CD] border-[#DEC0CD] dark:border-[#4A2E38]'
                          }`}
                        >
                          Lá {i + 1}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Philosophy & Disclaimer Note */}
      <div className="text-center max-w-xl mx-auto pt-2 pb-6 text-xs text-[#824458] dark:text-[#DEC0CD] leading-relaxed">
        <p>
          Tarot là một công cụ hỗ trợ chiêm nghiệm tâm lý và gợi mở góc nhìn. Hạnh phúc thật sự luôn nằm ở sự chân thành, lắng nghe và nỗ lực cùng nhau vun đắp mỗi ngày của hai bạn.
        </p>
        {/* Nguồn ảnh lá bài; nguồn bản scan chờ nhóm AI xác nhận (TODO.md). */}
        <p data-testid="tarot-credit" className="mt-2 text-[11px] opacity-80">
          Tranh Rider-Waite-Smith (1909) của Pamela Colman Smith
        </p>
      </div>
    </div>
  );
};
