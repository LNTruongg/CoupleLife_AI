import React, { useState, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  CareerTarotCard,
  CareerSpreadType,
  CAREER_SPREADS,
  CAREER_CARD_BACK,
  drawCareerTarotCards,
} from './careerTarotData';
import {
  interpretCareerTarotWithAi,
  CareerTarotAiData,
} from '../../services/careerTarotApi';
import {
  RotateCcw,
  Flame,
  Droplets,
  Wind,
  Mountain,
  Briefcase,
  HelpCircle,
  Eye,
  CheckCircle2,
  TrendingUp,
  Target,
  Compass,
  AlertCircle,
  Layers,
  Award,
  Moon,
} from 'lucide-react';

interface CareerTarotTabProps {
  onBackToLanding: () => void;
}

interface DrawnCareerCard {
  card: CareerTarotCard;
  isReversed: boolean;
}

const ELEMENT_INFO: Record<string, { label: string; icon: React.ReactNode; color: string }> = {
  Fire: {
    label: 'Lửa (Hành Động)',
    icon: <Flame className="w-3.5 h-3.5 text-[#E07A5F]" />,
    color: 'text-[#E07A5F] bg-[#251A35] border-[#40304F]',
  },
  Water: {
    label: 'Nước (Trực Giác)',
    icon: <Droplets className="w-3.5 h-3.5 text-[#81A1C1]" />,
    color: 'text-[#81A1C1] bg-[#251A35] border-[#40304F]',
  },
  Air: {
    label: 'Khí (Tư Duy)',
    icon: <Wind className="w-3.5 h-3.5 text-[#C5A3F0]" />,
    color: 'text-[#C5A3F0] bg-[#251A35] border-[#40304F]',
  },
  Earth: {
    label: 'Đất (Tài Chính & Thực Tế)',
    icon: <Mountain className="w-3.5 h-3.5 text-[#D4B77A]" />,
    color: 'text-[#D4B77A] bg-[#251A35] border-[#40304F]',
  },
};

const QUICK_QUESTION_SUGGESTIONS = [
  '🎯 Định hướng sự nghiệp trong 6 tháng tới của tôi ra sao?',
  '🔄 Tôi có nên chuyển công việc mới hay tiếp tục ở lại?',
  '📈 Cơ hội thăng tiến và những thách thức tiềm ẩn trong dự án?',
  '💡 Học tập nâng cao kỹ năng hay nên khởi nghiệp dự án riêng?',
  '💰 Tình hình tài chính, thu nhập và thời cơ đầu tư sắp tới?',
];

function toRoman(n: number): string {
  const map: [number, string][] = [
    [10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I'],
  ];
  let res = '';
  let num = n;
  for (const [val, sym] of map) {
    while (num >= val) {
      res += sym;
      num -= val;
    }
  }
  return res || String(n);
}

export const CareerTarotTab: React.FC<CareerTarotTabProps> = () => {
  const [spreadType, setSpreadType] = useState<CareerSpreadType>('three');
  const [userQuestion, setUserQuestion] = useState<string>('');
  const [phase, setPhase] = useState<'setup' | 'picking' | 'reading'>('setup');
  
  // Drawn cards and revealed states
  const [drawnCards, setDrawnCards] = useState<DrawnCareerCard[]>([]);
  const [revealedCards, setRevealedCards] = useState<boolean[]>([]);
  const [selectedCardIdx, setSelectedCardIdx] = useState<number | null>(null);

  // Card picking fan states
  const [pickedIndexes, setPickedIndexes] = useState<number[]>([]);
  const [shufflingFan, setShufflingFan] = useState<boolean>(false);

  // AI Interpretation states
  const [aiLoading, setAiLoading] = useState<boolean>(false);
  const [aiData, setAiData] = useState<CareerTarotAiData | null>(null);
  const [aiError, setAiError] = useState<string | null>(null);

  const aiSectionRef = useRef<HTMLDivElement>(null);
  const lastRequestKeyRef = useRef<string>('');

  const currentSpread = CAREER_SPREADS.find((s) => s.id === spreadType) || CAREER_SPREADS[1];

  const handleStartPicking = () => {
    setShufflingFan(true);
    setPickedIndexes([]);
    setDrawnCards([]);
    setRevealedCards([]);
    setSelectedCardIdx(null);
    setAiData(null);
    setAiError(null);
    setPhase('picking');

    setTimeout(() => {
      setShufflingFan(false);
    }, 700);
  };

  const handleAutoDraw = () => {
    const cards = drawCareerTarotCards(currentSpread.cardCount, true);
    setDrawnCards(cards);
    setRevealedCards(new Array(currentSpread.cardCount).fill(false));
    setSelectedCardIdx(0);
    setPhase('reading');
  };

  const handlePickCard = (fanCardIndex: number) => {
    if (pickedIndexes.includes(fanCardIndex)) return;
    if (pickedIndexes.length >= currentSpread.cardCount) return;

    const newPicked = [...pickedIndexes, fanCardIndex];
    setPickedIndexes(newPicked);

    if (newPicked.length === currentSpread.cardCount) {
      setTimeout(() => {
        const randomCards = drawCareerTarotCards(currentSpread.cardCount, true);
        setDrawnCards(randomCards);
        setRevealedCards(new Array(currentSpread.cardCount).fill(false));
        setSelectedCardIdx(0);
        setPhase('reading');
      }, 500);
    }
  };

  const handleRevealCard = (index: number) => {
    setRevealedCards((prev) => {
      const next = [...prev];
      next[index] = true;
      return next;
    });
    setSelectedCardIdx(index);
  };

  const handleRevealAll = () => {
    setRevealedCards(new Array(drawnCards.length).fill(true));
    if (selectedCardIdx === null) {
      setSelectedCardIdx(0);
    }
  };

  const allRevealed = drawnCards.length > 0 && revealedCards.every(Boolean);

  const handleRequestAiInterpretation = async () => {
    if (aiLoading) return;
    if (!allRevealed) {
      handleRevealAll();
    }

    // Chống request trùng lặp: nếu cùng bộ bài và câu hỏi đã có kết quả
    const currentKey = `${spreadType}|${userQuestion.trim().toLowerCase()}|${drawnCards.map((c) => `${c.card.id}_${c.isReversed}`).join('|')}`;
    if (aiData && lastRequestKeyRef.current === currentKey) {
      aiSectionRef.current?.scrollIntoView({ behavior: 'smooth' });
      return;
    }

    setAiLoading(true);
    setAiError(null);

    // Chỉ gửi dữ liệu các lá bài thực tế đã rút
    const payloadCards = drawnCards.map((d, idx) => {
      const pos = currentSpread.positions[idx] || { id: `pos_${idx}`, label: `Vị trí ${idx + 1}` };
      return {
        cardId: d.card.id,
        cardName: `${d.card.name} (${d.card.englishName})`,
        isReversed: d.isReversed,
        positionId: pos.id,
        positionName: pos.label,
        datasetInterpretation: d.isReversed ? d.card.careerReversed : d.card.careerUpright,
        careerAdvice: d.card.careerAdvice,
      };
    });

    try {
      const result = await interpretCareerTarotWithAi({
        userQuestion: userQuestion.trim() || undefined,
        spreadType: spreadType,
        cards: payloadCards,
      });
      setAiData(result);
      lastRequestKeyRef.current = currentKey;
      setTimeout(() => {
        aiSectionRef.current?.scrollIntoView({ behavior: 'smooth' });
      }, 200);
    } catch (err: any) {
      setAiError(err?.message || 'Không thể kết nối dịch vụ AI. Vui lòng thử lại sau.');
    } finally {
      setAiLoading(false);
    }
  };

  const activeDrawnCard = selectedCardIdx !== null ? drawnCards[selectedCardIdx] : null;
  const activePosition = selectedCardIdx !== null ? currentSpread.positions[selectedCardIdx] : null;

  const fanCardList = Array.from({ length: 18 }, (_, i) => ({
    rotate: (i - 8.5) * 6,
    x: (i - 8.5) * 20,
    delay: i * 0.02,
  }));

  return (
    <div className="bg-[#100D18] text-[#F2E9DF] p-4 sm:p-7 rounded-2xl border border-[#40304F] shadow-2xl space-y-7 animate-fadeIn font-sans selection:bg-[#6B46C1] selection:text-white">
      {/* ── 1. ARTISTIC HEADER BANNER ───────────────────────────────────── */}
      <div className="relative rounded-2xl overflow-hidden shadow-xl border border-[#40304F] bg-[#1C1428]">
        <div className="relative h-44 sm:h-56 w-full overflow-hidden bg-[#100D18]">
          <img
            src="/picture/love-corner/career-tarot-cover.jpg"
            alt="Tarot Sự Nghiệp & Tài Chính Cover"
            className="w-full h-full object-cover object-center opacity-80 transition-transform duration-700 hover:scale-105"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#100D18] via-[#100D18]/70 to-transparent" />
          <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,_var(--tw-gradient-stops))] from-transparent via-[#1C1428]/40 to-[#100D18]/90" />
          
          <div className="absolute bottom-4 left-5 sm:left-8 right-5 flex flex-col sm:flex-row sm:items-end justify-between gap-3">
            <div>
              <h1 className="font-serif text-2xl sm:text-3xl lg:text-4xl font-bold text-[#F2E9DF] tracking-wide drop-shadow-md flex items-center gap-2">
                <span>Tarot Sự Nghiệp & Tài Chính</span>
              </h1>
              <p className="text-xs sm:text-sm text-[#B9AACB] max-w-2xl mt-1 drop-shadow-sm">
                Giải mã vận trình công danh, khai phá cơ hội thăng tiến và đón nhận lời khuyên thực tế từ chuyên gia Tarot.
              </p>
            </div>

            {phase !== 'setup' && (
              <button
                onClick={() => setPhase('setup')}
                className="self-start sm:self-auto px-4 py-2 rounded-full text-xs font-semibold text-[#F2E9DF] bg-[#251A35] hover:bg-[#322347] border border-[#40304F] transition-all flex items-center gap-1.5 cursor-pointer shadow-sm"
              >
                <RotateCcw className="w-3.5 h-3.5 text-[#D4B77A]" />
                <span>Trải bài mới</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* ── 2. PERSONAL QUESTION & CONFIGURATION (Phase === 'setup') ─────── */}
      {phase === 'setup' && (
        <div className="bg-[#1C1428] rounded-2xl p-5 sm:p-7 border border-[#40304F] shadow-lg space-y-5">
          {/* Question Box */}
          <div className="space-y-3">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-xl bg-[#251A35] text-[#D4B77A] border border-[#40304F] flex items-center justify-center shrink-0">
                <HelpCircle className="w-4 h-4" />
              </div>
              <label className="block text-sm font-bold text-[#F2E9DF]">
                Bạn đang có điều gì băn khoăn về sự nghiệp?
              </label>
            </div>

            <div className="relative">
              <textarea
                value={userQuestion}
                onChange={(e) => setUserQuestion(e.target.value)}
                rows={3}
                placeholder="Ví dụ: Tôi đang phân vân có nên chuyển việc trong 3 tháng tới? Hoặc: Cơ hội thăng tiến và dự án mới của tôi ra sao?..."
                className="w-full px-4 py-3 rounded-xl border border-[#40304F] bg-[#140E1E] text-sm text-[#F2E9DF] placeholder-[#B9AACB]/50 focus:outline-none focus:ring-2 focus:ring-[#6B46C1] focus:border-transparent transition-all resize-none leading-relaxed"
              />
              {userQuestion.trim() && (
                <button
                  type="button"
                  onClick={() => setUserQuestion('')}
                  className="absolute top-3 right-3 text-xs text-[#B9AACB] hover:text-[#D4B77A] cursor-pointer"
                >
                  Xóa
                </button>
              )}
            </div>

            {/* Quick Suggestion Chips */}
            <div className="space-y-2">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-[#B9AACB]/80 flex items-center gap-1.5">
                <span>Gợi ý chủ đề thường gặp:</span>
              </span>
              <div className="flex flex-wrap gap-2">
                {QUICK_QUESTION_SUGGESTIONS.map((chip, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => setUserQuestion(chip.replace(/^[^\w\s]+\s*/, ''))}
                    className="text-xs px-3.5 py-1.5 rounded-full border border-[#40304F] bg-[#251A35] text-[#C5A3F0] hover:bg-[#6B46C1]/30 hover:border-[#C5A3F0]/60 hover:text-[#F2E9DF] transition-all cursor-pointer text-left"
                  >
                    {chip}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Spread Mode Selector */}
          <div className="pt-4 border-t border-[#40304F] space-y-3">
            <div className="flex items-center justify-between">
              <label className="block text-xs uppercase tracking-wider text-[#B9AACB] font-semibold">
                Chọn phương pháp trải bài:
              </label>
              <span className="text-xs text-[#D4B77A] font-medium">
                {currentSpread.cardCount} lá bài
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {CAREER_SPREADS.map((sp) => {
                const isSelected = spreadType === sp.id;
                return (
                  <button
                    key={sp.id}
                    type="button"
                    onClick={() => setSpreadType(sp.id)}
                    className={`p-4 rounded-xl text-left border transition-all cursor-pointer flex flex-col justify-between ${
                      isSelected
                        ? 'bg-[#251A35] border-[#D4B77A] text-[#F2E9DF] shadow-[0_0_15px_rgba(212,183,122,0.2)] ring-1 ring-[#D4B77A]'
                        : 'bg-[#140E1E] border-[#40304F] text-[#B9AACB] hover:border-[#6B46C1] hover:text-[#F2E9DF]'
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between mb-1.5">
                        <span className="font-semibold text-sm text-[#F2E9DF]">
                          {sp.name.split(' - ')[0]}
                        </span>
                        <span
                          className={`text-[10px] font-mono px-2 py-0.5 rounded-full font-bold ${
                            isSelected
                              ? 'bg-[#D4B77A] text-[#100D18]'
                              : 'bg-[#251A35] text-[#C5A3F0]'
                          }`}
                        >
                          {sp.cardCount} lá
                        </span>
                      </div>
                      <p className="text-xs text-[#B9AACB] leading-relaxed line-clamp-2">
                        {sp.description}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Actions */}
          <div className="flex flex-col sm:flex-row items-center justify-end gap-3 pt-3">
            <button
              onClick={handleAutoDraw}
              className="w-full sm:w-auto px-5 py-2.5 rounded-full text-xs sm:text-sm font-semibold text-[#C5A3F0] bg-[#251A35] hover:bg-[#322347] border border-[#40304F] transition-all cursor-pointer flex items-center justify-center gap-2"
            >
              <ZapIcon className="w-4 h-4 text-[#D4B77A]" />
              <span>Rút nhanh ngẫu nhiên</span>
            </button>

            <button
              onClick={handleStartPicking}
              className="w-full sm:w-auto px-6 py-2.5 rounded-full text-xs sm:text-sm font-bold text-white bg-[#6B46C1] hover:bg-[#805AD5] border border-[#805AD5]/60 shadow-[0_0_20px_rgba(107,70,193,0.35)] transition-all cursor-pointer flex items-center justify-center gap-2"
            >
              <Compass className="w-4 h-4 text-[#D4B77A]" />
              <span>Bắt đầu xòe bài & Tự chọn lá</span>
            </button>
          </div>
        </div>
      )}

      {/* ── 3. INTERACTIVE FANNED DECK PICKING (Phase === 'picking') ───────── */}
      {phase === 'picking' && (
        <div className="bg-[#1C1428] rounded-2xl p-6 sm:p-10 border border-[#40304F] shadow-2xl text-center space-y-6 relative overflow-hidden">
          <div className="space-y-2">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-bold bg-[#251A35] text-[#C5A3F0] border border-[#40304F]">
              <Compass className="w-3.5 h-3.5 text-[#D4B77A]" />
              <span>Phương thức: {currentSpread.name}</span>
            </div>
            <h2 className="font-serif text-2xl sm:text-3xl text-[#F2E9DF] font-bold">
              Hãy tĩnh tâm & Chạm tay chọn {currentSpread.cardCount} lá bài
            </h2>
            <p className="text-xs sm:text-sm text-[#B9AACB] max-w-lg mx-auto">
              Tập trung năng lượng vào câu hỏi của bạn. Mỗi lá bài bạn chạm vào sẽ bay vào vị trí tương ứng trong trải bài.
            </p>
          </div>

          {/* Progress Indicator */}
          <div className="max-w-xs mx-auto space-y-1.5">
            <div className="flex justify-between text-xs font-semibold text-[#F2E9DF]">
              <span>Tiến trình chọn bài:</span>
              <span className="font-mono text-[#D4B77A]">
                {pickedIndexes.length} / {currentSpread.cardCount} lá
              </span>
            </div>
            <div className="w-full h-2 bg-[#140E1E] rounded-full overflow-hidden border border-[#40304F]">
              <div
                className="h-full bg-gradient-to-r from-[#6B46C1] via-[#805AD5] to-[#D4B77A] transition-all duration-300"
                style={{ width: `${(pickedIndexes.length / currentSpread.cardCount) * 100}%` }}
              />
            </div>
          </div>

          {/* Fanned Cards */}
          <div className="relative flex items-center justify-center h-64 sm:h-72 w-full my-6">
            <AnimatePresence>
              {fanCardList.map((card, i) => {
                const isPicked = pickedIndexes.includes(i);
                return (
                  <motion.div
                    key={i}
                    onClick={() => handlePickCard(i)}
                    className="absolute cursor-pointer transition-transform"
                    style={{ originX: '50%', originY: '100%' }}
                    initial={{ rotate: 0, x: 0, y: 50, opacity: 0 }}
                    animate={{
                      rotate: shufflingFan
                        ? card.rotate + (Math.random() - 0.5) * 20
                        : card.rotate,
                      x: card.x,
                      y: isPicked ? -40 : 0,
                      opacity: isPicked ? 0.35 : 1,
                      scale: isPicked ? 0.95 : 1,
                    }}
                    whileHover={!isPicked ? { y: -25, scale: 1.08, zIndex: 30 } : {}}
                    transition={{ delay: card.delay, type: 'spring', stiffness: 220, damping: 20 }}
                  >
                    <div
                      className={`relative rounded-xl overflow-hidden shadow-xl border-2 transition-all ${
                        isPicked
                          ? 'border-[#40304F] opacity-35'
                          : 'border-[#40304F] hover:border-[#D4B77A] hover:shadow-[0_0_20px_rgba(212,183,122,0.45)]'
                      }`}
                      style={{ width: '92px', height: '148px' }}
                    >
                      <img
                        src={CAREER_CARD_BACK}
                        alt="Card Back"
                        className="w-full h-full object-cover"
                      />
                      <div className="absolute inset-0 bg-gradient-to-tr from-[#6B46C1]/20 via-transparent to-white/10" />
                    </div>
                  </motion.div>
                );
              })}
            </AnimatePresence>
          </div>

          <div className="flex items-center justify-center gap-4">
            <button
              onClick={handleAutoDraw}
              className="px-5 py-2 rounded-full text-xs font-semibold text-[#C5A3F0] bg-[#251A35] hover:bg-[#322347] border border-[#40304F] transition-all cursor-pointer"
            >
              Tự động rút đủ {currentSpread.cardCount} lá
            </button>
          </div>
        </div>
      )}

      {/* ── 4. READING TABLE & SPREAD LAYOUT (Phase === 'reading') ───────── */}
      {phase === 'reading' && (
        <div className="space-y-6">
          {/* Action Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3 bg-[#1C1428] p-4 rounded-xl border border-[#40304F]">
            <div className="flex items-center gap-2.5">
              <span className="font-serif text-sm sm:text-base font-bold text-[#F2E9DF]">
                {currentSpread.name}
              </span>
              <span className="text-xs px-2.5 py-0.5 rounded-full bg-[#251A35] text-[#D4B77A] font-mono border border-[#40304F]">
                {revealedCards.filter(Boolean).length}/{drawnCards.length} lá đã lật
              </span>
            </div>

            <div className="flex items-center gap-2">
              {!allRevealed && (
                <button
                  onClick={handleRevealAll}
                  className="px-4 py-1.5 rounded-full text-xs font-semibold text-white bg-[#6B46C1] hover:bg-[#805AD5] border border-[#805AD5]/50 shadow-sm cursor-pointer flex items-center gap-1.5"
                >
                  <Eye className="w-3.5 h-3.5" />
                  <span>Lật tất cả bài</span>
                </button>
              )}

              <button
                onClick={handleStartPicking}
                className="px-4 py-1.5 rounded-full text-xs font-semibold text-[#C5A3F0] bg-[#251A35] hover:bg-[#322347] border border-[#40304F] transition-all cursor-pointer flex items-center gap-1.5"
              >
                <RotateCcw className="w-3.5 h-3.5 text-[#D4B77A]" />
                <span>Rút lại</span>
              </button>
            </div>
          </div>

          {/* Reading Split Layout: Table (Left) & Interpretation Panel (Right) */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Left: Card Spread Table Canvas */}
            <div className="lg:col-span-7 bg-[#140E1E] rounded-2xl p-5 sm:p-8 border border-[#40304F] shadow-2xl min-h-[500px] flex flex-col justify-center items-center relative overflow-hidden">
              <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,_var(--tw-gradient-stops))] from-[#251A35]/50 via-[#140E1E]/80 to-[#100D18] pointer-events-none" />

              {/* Decorative mystical corner accents */}
              <div className="absolute top-3 left-3 text-[#D4B77A]/40 text-xs font-serif select-none pointer-events-none">✦</div>
              <div className="absolute top-3 right-3 text-[#D4B77A]/40 text-xs font-serif select-none pointer-events-none">✦</div>
              <div className="absolute bottom-3 left-3 text-[#D4B77A]/40 text-xs font-serif select-none pointer-events-none">✦</div>
              <div className="absolute bottom-3 right-3 text-[#D4B77A]/40 text-xs font-serif select-none pointer-events-none">✦</div>

              {/* SPREAD LAYOUTS */}
              {/* 1 Lá: Single Card */}
              {spreadType === 'single' && drawnCards.length > 0 && (
                <div className="relative z-10 flex flex-col items-center py-6">
                  <SpreadCardItem
                    drawnCard={drawnCards[0]}
                    position={currentSpread.positions[0]}
                    isRevealed={revealedCards[0]}
                    isActive={selectedCardIdx === 0}
                    onClick={() => handleRevealCard(0)}
                    size="lg"
                  />
                </div>
              )}

              {/* 3 Lá: Three Cards */}
              {spreadType === 'three' && (
                <div className="relative z-10 flex flex-wrap items-center justify-center gap-4 sm:gap-6 py-6 w-full">
                  {drawnCards.map((dc, idx) => (
                    <SpreadCardItem
                      key={idx}
                      drawnCard={dc}
                      position={currentSpread.positions[idx]}
                      isRevealed={revealedCards[idx]}
                      isActive={selectedCardIdx === idx}
                      onClick={() => handleRevealCard(idx)}
                      size="md"
                    />
                  ))}
                </div>
              )}

              {/* 5 Lá: Pentagram Spread */}
              {spreadType === 'pentagram' && (
                <div className="relative z-10 grid grid-cols-3 grid-rows-3 gap-3 sm:gap-4 w-full max-w-md py-4">
                  {/* Top (0) */}
                  <div className="col-start-2 row-start-1 flex justify-center">
                    {drawnCards[0] && (
                      <SpreadCardItem
                        drawnCard={drawnCards[0]}
                        position={currentSpread.positions[0]}
                        isRevealed={revealedCards[0]}
                        isActive={selectedCardIdx === 0}
                        onClick={() => handleRevealCard(0)}
                        size="sm"
                      />
                    )}
                  </div>
                  {/* Right Top (1) */}
                  <div className="col-start-3 row-start-2 flex justify-center">
                    {drawnCards[1] && (
                      <SpreadCardItem
                        drawnCard={drawnCards[1]}
                        position={currentSpread.positions[1]}
                        isRevealed={revealedCards[1]}
                        isActive={selectedCardIdx === 1}
                        onClick={() => handleRevealCard(1)}
                        size="sm"
                      />
                    )}
                  </div>
                  {/* Right Bottom (2) */}
                  <div className="col-start-3 row-start-3 flex justify-center">
                    {drawnCards[2] && (
                      <SpreadCardItem
                        drawnCard={drawnCards[2]}
                        position={currentSpread.positions[2]}
                        isRevealed={revealedCards[2]}
                        isActive={selectedCardIdx === 2}
                        onClick={() => handleRevealCard(2)}
                        size="sm"
                      />
                    )}
                  </div>
                  {/* Left Bottom (3) */}
                  <div className="col-start-1 row-start-3 flex justify-center">
                    {drawnCards[3] && (
                      <SpreadCardItem
                        drawnCard={drawnCards[3]}
                        position={currentSpread.positions[3]}
                        isRevealed={revealedCards[3]}
                        isActive={selectedCardIdx === 3}
                        onClick={() => handleRevealCard(3)}
                        size="sm"
                      />
                    )}
                  </div>
                  {/* Left Top (4) */}
                  <div className="col-start-1 row-start-2 flex justify-center">
                    {drawnCards[4] && (
                      <SpreadCardItem
                        drawnCard={drawnCards[4]}
                        position={currentSpread.positions[4]}
                        isRevealed={revealedCards[4]}
                        isActive={selectedCardIdx === 4}
                        onClick={() => handleRevealCard(4)}
                        size="sm"
                      />
                    )}
                  </div>
                </div>
              )}

              {/* 10 Lá: Celtic Cross */}
              {spreadType === 'celtic-cross' && (
                <div className="relative z-10 grid grid-cols-5 grid-rows-4 gap-2 sm:gap-3 w-full max-w-xl py-2">
                  {/* Crown (4) - Col 2/4, Row 1 */}
                  <div className="flex justify-center" style={{ gridColumn: '2 / 4', gridRow: '1 / 2' }}>
                    {drawnCards[4] && (
                      <SpreadCardItem
                        drawnCard={drawnCards[4]}
                        position={currentSpread.positions[4]}
                        isRevealed={revealedCards[4]}
                        isActive={selectedCardIdx === 4}
                        onClick={() => handleRevealCard(4)}
                        size="xs"
                      />
                    )}
                  </div>
                  {/* Past (3) - Col 1, Row 2/4 */}
                  <div className="flex justify-center items-center" style={{ gridColumn: '1 / 2', gridRow: '2 / 4' }}>
                    {drawnCards[3] && (
                      <SpreadCardItem
                        drawnCard={drawnCards[3]}
                        position={currentSpread.positions[3]}
                        isRevealed={revealedCards[3]}
                        isActive={selectedCardIdx === 3}
                        onClick={() => handleRevealCard(3)}
                        size="xs"
                      />
                    )}
                  </div>
                  {/* Heart (0) - Col 2, Row 2/4 */}
                  <div className="flex justify-center items-center" style={{ gridColumn: '2 / 3', gridRow: '2 / 4' }}>
                    {drawnCards[0] && (
                      <SpreadCardItem
                        drawnCard={drawnCards[0]}
                        position={currentSpread.positions[0]}
                        isRevealed={revealedCards[0]}
                        isActive={selectedCardIdx === 0}
                        onClick={() => handleRevealCard(0)}
                        size="xs"
                      />
                    )}
                  </div>
                  {/* Obstacle (1) - Col 3, Row 2/4 */}
                  <div className="flex justify-center items-center" style={{ gridColumn: '3 / 4', gridRow: '2 / 4' }}>
                    {drawnCards[1] && (
                      <SpreadCardItem
                        drawnCard={drawnCards[1]}
                        position={currentSpread.positions[1]}
                        isRevealed={revealedCards[1]}
                        isActive={selectedCardIdx === 1}
                        onClick={() => handleRevealCard(1)}
                        size="xs"
                      />
                    )}
                  </div>
                  {/* Future (5) - Col 4, Row 2/4 */}
                  <div className="flex justify-center items-center" style={{ gridColumn: '4 / 5', gridRow: '2 / 4' }}>
                    {drawnCards[5] && (
                      <SpreadCardItem
                        drawnCard={drawnCards[5]}
                        position={currentSpread.positions[5]}
                        isRevealed={revealedCards[5]}
                        isActive={selectedCardIdx === 5}
                        onClick={() => handleRevealCard(5)}
                        size="xs"
                      />
                    )}
                  </div>
                  {/* Shadow (2) - Col 2/4, Row 4 */}
                  <div className="flex justify-center" style={{ gridColumn: '2 / 4', gridRow: '4 / 5' }}>
                    {drawnCards[2] && (
                      <SpreadCardItem
                        drawnCard={drawnCards[2]}
                        position={currentSpread.positions[2]}
                        isRevealed={revealedCards[2]}
                        isActive={selectedCardIdx === 2}
                        onClick={() => handleRevealCard(2)}
                        size="xs"
                      />
                    )}
                  </div>
                  {/* Staff Column (6, 7, 8, 9) - Col 5, Rows 4 -> 1 */}
                  {[6, 7, 8, 9].map((posIdx, i) => (
                    <div
                      key={posIdx}
                      className="flex justify-center items-center"
                      style={{ gridColumn: '5 / 6', gridRow: `${4 - i} / ${5 - i}` }}
                    >
                      {drawnCards[posIdx] && (
                        <SpreadCardItem
                          drawnCard={drawnCards[posIdx]}
                          position={currentSpread.positions[posIdx]}
                          isRevealed={revealedCards[posIdx]}
                          isActive={selectedCardIdx === posIdx}
                          onClick={() => handleRevealCard(posIdx)}
                          size="xs"
                        />
                      )}
                    </div>
                  ))}
                </div>
              )}

              {/* Hint footer */}
              <div className="mt-4 text-[11px] text-[#B9AACB]/70 tracking-wide text-center">
                ✦ Bấm vào từng lá bài để lật mở và xem luận giải chi tiết ✦
              </div>
            </div>

            {/* Right: Detailed Interpretation Panel (#251A35) */}
            <div className="lg:col-span-5 bg-[#251A35] rounded-2xl p-5 sm:p-6 border border-[#40304F] shadow-lg space-y-5">
              {activeDrawnCard && activePosition ? (
                <div className="space-y-4 animate-fadeIn">
                  {/* Position Badge & Arcana */}
                  <div className="flex items-center justify-between border-b border-[#40304F] pb-3">
                    <div className="flex items-center gap-2">
                      <span className="w-6 h-6 rounded-md bg-[#1C1428] text-[#D4B77A] border border-[#40304F] font-mono font-bold text-xs flex items-center justify-center">
                        {toRoman((selectedCardIdx || 0) + 1)}
                      </span>
                      <div>
                        <h4 className="text-xs uppercase tracking-wider font-bold text-[#C5A3F0]">
                          {activePosition.label}
                        </h4>
                        <p className="text-[11px] text-[#B9AACB]">
                          {activePosition.description}
                        </p>
                      </div>
                    </div>

                    <span
                      className={`text-xs px-2.5 py-1 rounded-full font-bold border ${
                        activeDrawnCard.isReversed
                          ? 'bg-rose-950/60 text-rose-300 border-rose-800'
                          : 'bg-[#1C1428] text-[#D4B77A] border-[#D4B77A]/40'
                      }`}
                    >
                      {activeDrawnCard.isReversed ? 'Bài Ngược (Reversed)' : 'Bài Xuôi (Upright)'}
                    </span>
                  </div>

                  {/* Card Preview and Title */}
                  <div className="flex items-center gap-4">
                    <div className="w-16 h-28 rounded-lg overflow-hidden border-2 border-[#D4B77A] shadow-md shrink-0 bg-[#1C1428]">
                      <img
                        src={activeDrawnCard.card.image}
                        alt={activeDrawnCard.card.name}
                        className={`w-full h-full object-cover transition-transform ${
                          activeDrawnCard.isReversed ? 'rotate-180' : ''
                        }`}
                      />
                    </div>

                    <div className="space-y-1">
                      <h3 className="font-serif text-lg sm:text-xl font-bold text-[#D4B77A]">
                        {activeDrawnCard.card.name}
                      </h3>
                      <p className="text-xs text-[#B9AACB] italic">
                        {activeDrawnCard.card.englishName}
                      </p>
                      {activeDrawnCard.card.element && (
                        <div className="pt-1">
                          {Object.entries(ELEMENT_INFO).map(([key, val]) => {
                            if (activeDrawnCard.card.element?.includes(key) || activeDrawnCard.card.element?.includes(val.label.split(' ')[0])) {
                              return (
                                <span
                                  key={key}
                                  className={`inline-flex items-center gap-1 text-[11px] px-2 py-0.5 rounded-md border font-medium ${val.color}`}
                                >
                                  {val.icon}
                                  <span>{val.label}</span>
                                </span>
                              );
                            }
                            return null;
                          })}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Career Interpretation Content */}
                  <div className="bg-[#1C1428] rounded-xl p-4 border border-[#40304F] space-y-3">
                    <div>
                      <h5 className="text-xs font-bold uppercase tracking-wider text-[#C5A3F0] flex items-center gap-1.5 mb-1.5">
                        <Briefcase className="w-3.5 h-3.5 text-[#D4B77A]" />
                        <span>Luận giải sự nghiệp tại vị trí này</span>
                      </h5>
                      <p className="text-xs sm:text-sm text-[#F2E9DF] leading-relaxed">
                        {activeDrawnCard.isReversed
                          ? activeDrawnCard.card.careerReversed
                          : activeDrawnCard.card.careerUpright}
                      </p>
                    </div>

                    {activeDrawnCard.card.careerAdvice && (
                      <div className="pt-2 border-t border-[#40304F]">
                        <h5 className="text-xs font-bold uppercase tracking-wider text-[#D4B77A] flex items-center gap-1.5 mb-1">
                          <Target className="w-3.5 h-3.5" />
                          <span>Lời khuyên hành động thực tế</span>
                        </h5>
                        <p className="text-xs text-[#B9AACB] leading-relaxed">
                          {activeDrawnCard.card.careerAdvice}
                        </p>
                      </div>
                    )}

                    {activeDrawnCard.card.reflectionQuestion && (
                      <div className="pt-2 border-t border-[#40304F]">
                        <h5 className="text-xs font-bold uppercase tracking-wider text-[#C5A3F0] flex items-center gap-1.5 mb-1">
                          <Compass className="w-3.5 h-3.5 text-[#D4B77A]" />
                          <span>Câu hỏi tự chiêm nghiệm</span>
                        </h5>
                        <p className="text-xs italic text-[#B9AACB]">
                          "{activeDrawnCard.card.reflectionQuestion}"
                        </p>
                      </div>
                    )}
                  </div>
                </div>
              ) : (
                <div className="text-center py-12 space-y-3">
                  <div className="w-12 h-12 rounded-full bg-[#1C1428] text-[#D4B77A] border border-[#40304F] flex items-center justify-center mx-auto">
                    <Compass className="w-6 h-6 text-[#D4B77A]" />
                  </div>
                  <h4 className="font-serif text-base font-bold text-[#F2E9DF]">
                    Chưa chọn lá bài nào
                  </h4>
                  <p className="text-xs text-[#B9AACB] max-w-xs mx-auto">
                    Hãy bấm vào một lá bài đã lật trên bàn trải bài để xem luận giải và hướng dẫn cụ thể.
                  </p>
                </div>
              )}
            </div>
          </div>

          {/* ── 5. AI PERSONALIZED INTERPRETATION CALLOUT ───────────────── */}
          <div
            ref={aiSectionRef}
            className="rounded-2xl p-6 sm:p-8 bg-[#1C1428] border border-[#40304F] shadow-2xl space-y-6"
          >
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-[#40304F]">
              <div className="space-y-1">
                <h3 className="font-serif text-xl sm:text-2xl font-bold text-[#F2E9DF] tracking-wide">
                  Luận giải dành riêng cho bạn
                </h3>
                <p className="text-xs sm:text-sm text-[#B9AACB] max-w-2xl">
                  {userQuestion.trim()
                    ? `Kết hợp câu hỏi của bạn ("${userQuestion.trim().slice(0, 70)}...") với năng lượng trải bài để đưa ra định hướng chiến lược sự nghiệp.`
                    : 'AI sẽ phân tích bức tranh tổng thể đa chiều từ tất cả các lá bài đã rút để vạch ra lộ trình phát triển phù hợp.'}
                </p>
              </div>

              <button
                onClick={handleRequestAiInterpretation}
                disabled={aiLoading}
                className="px-6 py-3 rounded-full text-xs sm:text-sm font-bold text-white bg-[#6B46C1] hover:bg-[#805AD5] border border-[#805AD5]/60 shadow-[0_0_20px_rgba(107,70,193,0.4)] transition-all cursor-pointer flex items-center justify-center gap-2 disabled:opacity-50 shrink-0"
              >
                {aiLoading ? (
                  <>
                    <RotateCcw className="w-4 h-4 animate-spin text-[#D4B77A]" />
                    <span>AI đang phân tích sâu...</span>
                  </>
                ) : (
                  <span>Luận giải dành riêng cho tôi</span>
                )}
              </button>
            </div>

            {/* AI Error Notification */}
            {aiError && (
              <div className="p-4 rounded-xl bg-rose-950/60 border border-rose-800 text-rose-200 text-xs sm:text-sm flex items-start gap-3">
                <AlertCircle className="w-5 h-5 shrink-0 text-rose-400 mt-0.5" />
                <div>
                  <p className="font-semibold">Lưu ý kết nối AI:</p>
                  <p>{aiError}</p>
                </div>
              </div>
            )}

            {/* AI Generated Dossier */}
            {aiData && (
              <div className="space-y-6 pt-2 animate-fadeIn">
                {aiData.notice && (
                  <div className="p-3.5 rounded-xl bg-[#251A35] border border-[#40304F] text-xs text-[#C5A3F0] flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 text-[#D4B77A] shrink-0" />
                    <span>{aiData.notice}</span>
                  </div>
                )}

                {/* 1. Overview Message */}
                <div className="bg-[#251A35] rounded-xl p-5 border border-[#40304F] space-y-2">
                  <h4 className="text-xs uppercase tracking-wider text-[#D4B77A] font-bold flex items-center gap-2">
                    <Award className="w-4 h-4" />
                    <span>1. Thông Điệp Tổng Quan Sự Nghiệp</span>
                  </h4>
                  <p className="text-sm sm:text-base text-[#F2E9DF] leading-relaxed font-serif italic">
                    "{aiData.overviewMessage}"
                  </p>
                </div>

                {/* 2. Card Interpretations in context */}
                <div className="space-y-3">
                  <h4 className="text-xs uppercase tracking-wider text-[#C5A3F0] font-bold flex items-center gap-2">
                    <Layers className="w-4 h-4 text-[#D4B77A]" />
                    <span>2. Luận Giải Từng Lá Bài Theo Ngữ Cảnh</span>
                  </h4>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {aiData.cardInterpretations.map((ci, idx) => (
                      <div
                        key={idx}
                        className="bg-[#251A35] rounded-xl p-4 border border-[#40304F] space-y-2"
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-bold text-[#D4B77A]">
                            [{ci.positionName}]
                          </span>
                          <span className="text-[11px] px-2 py-0.5 rounded-full bg-[#1C1428] text-[#C5A3F0] font-mono border border-[#40304F]">
                            {ci.isReversed ? 'Bài Ngược' : 'Bài Xuôi'}
                          </span>
                        </div>
                        <h5 className="font-serif text-sm font-bold text-[#F2E9DF]">
                          {ci.cardName}
                        </h5>
                        <p className="text-xs text-[#B9AACB] leading-relaxed">
                          {ci.interpretation}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>

                {/* 3. Opportunities & Challenges */}
                <div className="bg-[#251A35] rounded-xl p-5 border border-[#40304F] space-y-2">
                  <h4 className="text-xs uppercase tracking-wider text-[#D4B77A] font-bold flex items-center gap-2">
                    <TrendingUp className="w-4 h-4" />
                    <span>3. Cơ Hội Tiềm Năng & Thách Thức Cốt Lõi</span>
                  </h4>
                  <p className="text-xs sm:text-sm text-[#F2E9DF] leading-relaxed">
                    {aiData.opportunitiesAndChallenges}
                  </p>
                </div>

                {/* 4. Practical Action Steps */}
                <div className="bg-[#251A35] rounded-xl p-5 border border-[#40304F] space-y-3">
                  <h4 className="text-xs uppercase tracking-wider text-[#C5A3F0] font-bold flex items-center gap-2">
                    <Target className="w-4 h-4 text-[#D4B77A]" />
                    <span>4. Các Bước Hành Động Cụ Thể Trong Thực Tế</span>
                  </h4>
                  <ul className="space-y-2">
                    {aiData.practicalAdvice.map((step, idx) => (
                      <li key={idx} className="flex items-start gap-2.5 text-xs sm:text-sm text-[#F2E9DF]">
                        <CheckCircle2 className="w-4 h-4 text-[#D4B77A] shrink-0 mt-0.5" />
                        <span>{step}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                {/* 5. Strategic Career Direction */}
                <div className="bg-[#251A35] rounded-xl p-5 border border-[#40304F] space-y-2">
                  <h4 className="text-xs uppercase tracking-wider text-[#D4B77A] font-bold flex items-center gap-2">
                    <Compass className="w-4 h-4" />
                    <span>5. Định Hướng Phát Triển Ngắn Hạn & Trung Hạn</span>
                  </h4>
                  <p className="text-xs sm:text-sm text-[#F2E9DF] leading-relaxed">
                    {aiData.careerDirection}
                  </p>
                </div>

                {/* 6. Reflection Question */}
                <div className="bg-[#251A35] rounded-xl p-5 border border-[#D4B77A]/50 space-y-2">
                  <h4 className="text-xs uppercase tracking-wider text-[#C5A3F0] font-bold flex items-center gap-2">
                    <HelpCircle className="w-4 h-4 text-[#D4B77A]" />
                    <span>6. Câu Hỏi Tự Chiêm Nghiệm</span>
                  </h4>
                  <p className="text-xs sm:text-sm text-[#D4B77A] italic leading-relaxed">
                    "{aiData.reflectionQuestion}"
                  </p>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ── 6. MYSTICAL DISCLAIMER (Replaces old red notice) ─────────────── */}
      <div className="flex items-center justify-center gap-2.5 p-4 rounded-xl bg-[#1C1428] border border-[#40304F] text-center shadow-sm">
        <Moon className="w-4 h-4 text-[#C5A3F0] shrink-0" />
        <p className="text-xs italic text-[#C5A3F0] tracking-wide">
          “Tarot là tấm gương để chiêm nghiệm, không phải lời định đoạt tương lai. Mọi lựa chọn vẫn nằm trong tay bạn.”
        </p>
      </div>
    </div>
  );
};

// Sub-component for rendering single card item on reading table with 3D flip effect
interface SpreadCardItemProps {
  drawnCard: DrawnCareerCard;
  position?: { label: string; description?: string };
  isRevealed: boolean;
  isActive: boolean;
  onClick: () => void;
  size?: 'xs' | 'sm' | 'md' | 'lg';
}

const SpreadCardItem: React.FC<SpreadCardItemProps> = ({
  drawnCard,
  position,
  isRevealed,
  isActive,
  onClick,
  size = 'md',
}) => {
  const sizeMap = {
    xs: { w: '70px', h: '112px' },
    sm: { w: '84px', h: '136px' },
    md: { w: '104px', h: '168px' },
    lg: { w: '132px', h: '212px' },
  };

  const { w, h } = sizeMap[size];

  return (
    <div className="flex flex-col items-center gap-1.5">
      <motion.div
        onClick={onClick}
        whileHover={{ scale: 1.05 }}
        whileTap={{ scale: 0.98 }}
        className={`relative rounded-xl cursor-pointer select-none transition-all ${
          isActive
            ? 'ring-2 ring-[#D4B77A] shadow-[0_0_20px_rgba(212,183,122,0.6)]'
            : !isRevealed
            ? 'hover:ring-2 hover:ring-[#805AD5] shadow-md animate-pulse'
            : 'hover:shadow-[0_0_15px_rgba(107,70,193,0.3)]'
        }`}
        style={{
          width: w,
          height: h,
          perspective: '1000px',
        }}
      >
        <motion.div
          className="relative w-full h-full rounded-xl"
          style={{ transformStyle: 'preserve-3d' }}
          animate={{ rotateY: isRevealed ? 180 : 0 }}
          transition={{ duration: 0.6, type: 'spring', stiffness: 260, damping: 20 }}
        >
          {/* Card Back (Face Down) */}
          <div
            className="absolute inset-0 rounded-xl overflow-hidden border-2 border-[#40304F] shadow-md bg-[#1C1428]"
            style={{ backfaceVisibility: 'hidden' }}
          >
            <img
              src={CAREER_CARD_BACK}
              alt="Card Back"
              className="w-full h-full object-cover"
            />
            <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,_var(--tw-gradient-stops))] from-transparent via-[#251A35]/30 to-[#100D18]/80" />
          </div>

          {/* Card Front (Face Up) */}
          <div
            className="absolute inset-0 rounded-xl overflow-hidden border-2 border-[#D4B77A] bg-[#1C1428] shadow-md"
            style={{
              backfaceVisibility: 'hidden',
              transform: 'rotateY(180deg)',
            }}
          >
            <img
              src={drawnCard.card.image}
              alt={drawnCard.card.name}
              className={`w-full h-full object-cover ${
                drawnCard.isReversed ? 'rotate-180' : ''
              }`}
            />
            {drawnCard.isReversed && (
              <span className="absolute bottom-1 right-1 px-1.5 py-0.5 rounded text-[8px] font-bold bg-rose-950/80 text-rose-300 border border-rose-700/60">
                Ngược
              </span>
            )}
          </div>
        </motion.div>
      </motion.div>

      {/* Position Label */}
      {position && (
        <span className="text-[10px] font-semibold text-[#C5A3F0] text-center max-w-[90px] truncate leading-tight">
          {position.label}
        </span>
      )}
    </div>
  );
};

function ZapIcon(props: React.SVGProps<SVGSVGElement>) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      {...props}
    >
      <polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2" />
    </svg>
  );
}
