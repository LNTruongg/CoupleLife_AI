import React, { useState, useRef } from 'react';
import { EntertainmentNotice } from './EntertainmentNotice';
import {
  calculateLifePath,
  calculateCoupleCompatibility,
  validateBirthDate,
  formatBirthDateInput,
  LifePathResult,
  CoupleCompatibilityResult
} from './numerologyEngine';
import { AlertCircle, Info } from 'lucide-react';

interface NumerologyTabProps {
  onBackToLanding: () => void;
}

interface SmartBirthDateInputProps {
  id?: string;
  label: string;
  value: string;
  onChange: (val: string) => void;
  error?: string;
  placeholder?: string;
}

export const SmartBirthDateInput: React.FC<SmartBirthDateInputProps> = ({
  id,
  label,
  value,
  onChange,
  error,
  placeholder = 'DD/MM/YYYY'
}) => {
  const inputRef = useRef<HTMLInputElement>(null);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const inputEl = e.target;
    const rawValue = inputEl.value;
    const prevCursor = inputEl.selectionStart || 0;

    // Count how many digits were before cursor prior to formatting
    const digitsBeforeCursor = rawValue.slice(0, prevCursor).replace(/\D/g, '').length;

    const formatted = formatBirthDateInput(rawValue);
    onChange(formatted);

    // Keep cursor position stable across formatting
    requestAnimationFrame(() => {
      if (!inputRef.current) return;
      let newCursor = 0;
      let countedDigits = 0;
      for (let i = 0; i < formatted.length; i++) {
        if (/\d/.test(formatted[i])) {
          countedDigits++;
        }
        if (countedDigits === digitsBeforeCursor) {
          newCursor = i + 1;
          break;
        }
      }
      if (digitsBeforeCursor === 0) newCursor = 0;
      inputRef.current.setSelectionRange(newCursor, newCursor);
    });
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace') {
      const inputEl = inputRef.current;
      if (!inputEl) return;
      const { selectionStart, selectionEnd } = inputEl;
      if (selectionStart !== null && selectionStart === selectionEnd) {
        // If cursor is immediately after a '/' (index 3: 'DD/|' or index 6: 'DD/MM/|'),
        // delete the preceding digit as well to make backspacing intuitive
        if (selectionStart === 3 || selectionStart === 6) {
          e.preventDefault();
          const val = inputEl.value;
          const newVal = val.slice(0, selectionStart - 2) + val.slice(selectionStart);
          const formatted = formatBirthDateInput(newVal);
          onChange(formatted);
          requestAnimationFrame(() => {
            const newPos = selectionStart - 2;
            inputEl.setSelectionRange(newPos, newPos);
          });
        }
      }
    }
  };

  return (
    <div className="space-y-1.5 text-left">
      <label
        htmlFor={id}
        className="block text-xs uppercase tracking-wider text-[#A47550] dark:text-[#C9A88F] font-semibold"
      >
        {label}
      </label>
      <div className="relative">
        <input
          ref={inputRef}
          id={id}
          type="text"
          inputMode="numeric"
          autoComplete="off"
          maxLength={10}
          value={value}
          onChange={handleChange}
          onKeyDown={handleKeyDown}
          placeholder={placeholder}
          className={`w-full px-4 py-3 bg-[#FFF4E6] dark:bg-[#291D15] border rounded-xl text-base sm:text-sm font-medium text-[#3D2210] dark:text-[#FAF2F0] focus:outline-none transition-colors tracking-wide placeholder:text-[#A47550]/60 dark:placeholder:text-[#C9A88F]/50 ${
            error
              ? 'border-rose-400 dark:border-rose-700 focus:border-rose-500'
              : 'border-[#E8C7A2] dark:border-[#473224] focus:border-[#C47A32] dark:focus:border-[#D9A467]'
          }`}
        />
      </div>
      {error && (
        <div className="flex items-center gap-1.5 text-xs text-rose-600 dark:text-rose-400 pt-0.5 animate-fadeIn">
          <AlertCircle className="w-3.5 h-3.5 shrink-0" />
          <span>{error}</span>
        </div>
      )}
    </div>
  );
};

export const NumerologyTab: React.FC<NumerologyTabProps> = () => {
  const [mode, setMode] = useState<'single' | 'couple'>('single');

  // Form Inputs: Hoàn toàn để trống ban đầu theo yêu cầu
  const [singleDob, setSingleDob] = useState<string>('');
  const [coupleDob1, setCoupleDob1] = useState<string>('');
  const [coupleDob2, setCoupleDob2] = useState<string>('');

  // Per-field Error Messages
  const [singleError, setSingleError] = useState<string>('');
  const [coupleError1, setCoupleError1] = useState<string>('');
  const [coupleError2, setCoupleError2] = useState<string>('');
  const [generalError, setGeneralError] = useState<string>('');

  // Results
  const [singleResult, setSingleResult] = useState<LifePathResult | null>(null);
  const [coupleResult, setCoupleResult] = useState<CoupleCompatibilityResult | null>(null);
  const [showTrace, setShowTrace] = useState<boolean>(false);

  const handleCalculateSingle = (e: React.FormEvent) => {
    e.preventDefault();
    setSingleError('');
    setGeneralError('');

    const validation = validateBirthDate(singleDob);
    if (!validation.valid) {
      setSingleError(validation.error || 'Ngày sinh không hợp lệ');
      return;
    }

    const res = calculateLifePath(singleDob);
    if (res) {
      setSingleResult(res);
    } else {
      setGeneralError('Không thể tính toán con số chủ đạo');
    }
  };

  const handleCalculateCouple = (e: React.FormEvent) => {
    e.preventDefault();
    setCoupleError1('');
    setCoupleError2('');
    setGeneralError('');

    let hasError = false;
    const v1 = validateBirthDate(coupleDob1);
    if (!v1.valid) {
      setCoupleError1(v1.error || 'Ngày sinh của bạn không hợp lệ');
      hasError = true;
    }

    const v2 = validateBirthDate(coupleDob2);
    if (!v2.valid) {
      setCoupleError2(v2.error || 'Ngày sinh người ấy không hợp lệ');
      hasError = true;
    }

    if (hasError) return;

    const res = calculateCoupleCompatibility(coupleDob1, coupleDob2);
    if (res) {
      setCoupleResult(res);
    } else {
      setGeneralError('Không thể tính toán con số hòa hợp');
    }
  };

  const resetAll = () => {
    setSingleResult(null);
    setCoupleResult(null);
    setSingleError('');
    setCoupleError1('');
    setCoupleError2('');
    setGeneralError('');
    setShowTrace(false);
  };

  return (
    <div className="space-y-8 animate-fadeIn">
      {/* Control Panel: Mode Selection */}
      <div className="bg-[#FFF4E6] dark:bg-[#291D15] rounded-2xl p-5 sm:p-7 border border-[#E8C7A2] dark:border-[#473224] shadow-[0_4px_20px_rgba(196,122,50,0.06)] space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-[#E8C7A2]/50 dark:border-[#473224]">
          <div>
            <h2 className="font-serif text-xl sm:text-2xl text-[#9A4D16] dark:text-[#F5D2B8] font-bold">
              Thần Số Học Pythagoras
            </h2>
            <p className="text-xs sm:text-sm text-[#A47550] dark:text-[#C9A88F] mt-0.5">
              Khám phá con số chủ đạo và nhịp điệu gắn kết của hai người qua ngày sinh
            </p>
          </div>

          {/* Mode Switcher */}
          <div className="inline-flex p-1 bg-[#F8E3CC] dark:bg-[#1E1611] rounded-full border border-[#E8C7A2] dark:border-[#473224] self-start sm:self-auto">
            <button
              onClick={() => {
                setMode('single');
                resetAll();
              }}
              className={`px-4 py-1.5 rounded-full text-xs font-medium transition-all cursor-pointer ${
                mode === 'single'
                  ? 'bg-[#C47A32] text-white shadow-xs font-semibold'
                  : 'text-[#A47550] dark:text-[#C9A88F] hover:text-[#9A4D16] dark:hover:text-[#FFF4E6]'
              }`}
            >
              Cá Nhân
            </button>
            <button
              onClick={() => {
                setMode('couple');
                resetAll();
              }}
              className={`px-4 py-1.5 rounded-full text-xs font-medium transition-all cursor-pointer ${
                mode === 'couple'
                  ? 'bg-[#C47A32] text-white shadow-xs font-semibold'
                  : 'text-[#A47550] dark:text-[#C9A88F] hover:text-[#9A4D16] dark:hover:text-[#FFF4E6]'
              }`}
            >
              Cặp Đôi Hòa Hợp
            </button>
          </div>
        </div>

        {/* Form Input Section */}
        {mode === 'single' ? (
          <form onSubmit={handleCalculateSingle} className="space-y-4 max-w-lg mx-auto">
            <SmartBirthDateInput
              id="single-birthdate-input"
              label="Ngày sinh của bạn (theo giấy tờ / dương lịch):"
              value={singleDob}
              onChange={(val) => {
                setSingleDob(val);
                if (singleError) setSingleError('');
              }}
              error={singleError}
              placeholder="DD/MM/YYYY"
            />

            {generalError && (
              <div className="flex items-center gap-2 text-xs text-rose-600 bg-rose-50 dark:bg-rose-950/30 p-3 rounded-xl border border-rose-200 dark:border-rose-900/40">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{generalError}</span>
              </div>
            )}

            <div className="text-center pt-2">
              <button
                type="submit"
                className="bg-[#C47A32] hover:bg-[#AB6526] text-white px-8 py-3 rounded-full text-xs sm:text-sm font-semibold uppercase tracking-wider shadow-md hover:shadow-lg transition-all cursor-pointer active:scale-95"
              >
                Khám phá con số chủ đạo
              </button>
            </div>
          </form>
        ) : (
          <form onSubmit={handleCalculateCouple} className="space-y-5 max-w-2xl mx-auto">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <SmartBirthDateInput
                id="couple-birthdate-1"
                label="Ngày sinh của bạn:"
                value={coupleDob1}
                onChange={(val) => {
                  setCoupleDob1(val);
                  if (coupleError1) setCoupleError1('');
                }}
                error={coupleError1}
                placeholder="DD/MM/YYYY"
              />

              <SmartBirthDateInput
                id="couple-birthdate-2"
                label="Ngày sinh của người ấy:"
                value={coupleDob2}
                onChange={(val) => {
                  setCoupleDob2(val);
                  if (coupleError2) setCoupleError2('');
                }}
                error={coupleError2}
                placeholder="DD/MM/YYYY"
              />
            </div>

            {generalError && (
              <div className="flex items-center gap-2 text-xs text-rose-600 bg-rose-50 dark:bg-rose-950/30 p-3 rounded-xl border border-rose-200 dark:border-rose-900/40">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{generalError}</span>
              </div>
            )}

            <div className="text-center pt-2">
              <button
                type="submit"
                className="bg-[#C47A32] hover:bg-[#AB6526] text-white px-8 py-3 rounded-full text-xs sm:text-sm font-semibold uppercase tracking-wider shadow-md hover:shadow-lg transition-all cursor-pointer active:scale-95"
              >
                Xem năng lượng gắn kết của hai người
              </button>
            </div>
          </form>
        )}
      </div>

      {/* Single Mode Result */}
      {mode === 'single' && singleResult && (
        <div className="bg-[#FFF4E6] dark:bg-[#291D15] rounded-3xl p-6 sm:p-10 border border-[#E8C7A2] dark:border-[#473224] shadow-[0_8px_30px_rgba(196,122,50,0.06)] space-y-8 animate-fadeIn max-w-3xl mx-auto">
          <EntertainmentNotice theme="amber" />
          {/* Header Badge */}
          <div className="flex flex-col sm:flex-row items-center sm:items-start gap-6 pb-6 border-b border-[#E8C7A2]/50 dark:border-[#473224]">
            {/* Number Circle */}
            <div className="w-24 h-24 sm:w-28 sm:h-28 rounded-2xl bg-[#F8E3CC] dark:bg-[#1E1611] border-2 border-[#C47A32] dark:border-[#D9A467] flex flex-col items-center justify-center shrink-0 shadow-sm">
              <span className="text-[10px] font-bold uppercase tracking-widest text-[#A47550] dark:text-[#C9A88F]">
                Con Số Chủ Đạo
              </span>
              <span className="font-serif text-4xl sm:text-5xl font-bold text-[#9A4D16] dark:text-[#D9A467]">
                {singleResult.value}
              </span>
            </div>

            <div className="text-center sm:text-left space-y-1.5 flex-1">
              <div className="inline-flex items-center gap-2">
                <span className="text-xs uppercase tracking-widest text-[#C47A32] dark:text-[#D9A467] font-bold">
                  {singleResult.isMasterNumber ? 'Master Number' : 'Hệ Thống Pythagoras'}
                </span>
                <span className="text-xs text-[#A47550] dark:text-[#C9A88F]">
                  • Sinh ngày {singleResult.rawDate}
                </span>
              </div>
              <h3 className="font-serif text-2xl sm:text-3xl text-[#9A4D16] dark:text-[#F5D2B8] font-bold">
                {singleResult.title}
              </h3>
              <p className="text-xs sm:text-sm text-[#A47550] dark:text-[#C9A88F] italic">
                {singleResult.keywords}
              </p>
            </div>
          </div>

          {/* Interpretation Details */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 text-left">
            <div className="space-y-1.5 bg-[#F8E3CC]/50 dark:bg-[#1E1611] p-5 rounded-2xl border border-[#E8C7A2]/60 dark:border-[#473224]">
              <h4 className="text-xs uppercase tracking-wider font-bold text-[#9A4D16] dark:text-[#D9A467]">
                Đặc điểm tính cách
              </h4>
              <p className="text-sm text-[#3D2210] dark:text-[#FAF2F0] leading-relaxed">
                {singleResult.personality}
              </p>
            </div>

            <div className="space-y-1.5 bg-[#F8E3CC]/50 dark:bg-[#1E1611] p-5 rounded-2xl border border-[#E8C7A2]/60 dark:border-[#473224]">
              <h4 className="text-xs uppercase tracking-wider font-bold text-[#9A4D16] dark:text-[#D9A467]">
                Ngôn ngữ trong tình yêu
              </h4>
              <p className="text-sm text-[#3D2210] dark:text-[#FAF2F0] leading-relaxed">
                {singleResult.loveStyle}
              </p>
            </div>

            <div className="space-y-1.5 bg-[#F8E3CC]/50 dark:bg-[#1E1611] p-5 rounded-2xl border border-[#E8C7A2]/60 dark:border-[#473224]">
              <h4 className="text-xs uppercase tracking-wider font-bold text-[#9A4D16] dark:text-[#D9A467]">
                Điểm cần lưu ý khi yêu
              </h4>
              <p className="text-sm text-[#A47550] dark:text-[#C9A88F] leading-relaxed">
                {singleResult.caution}
              </p>
            </div>

            <div className="space-y-1.5 bg-[#F8E3CC]/50 dark:bg-[#1E1611] p-5 rounded-2xl border border-[#E8C7A2]/60 dark:border-[#473224]">
              <h4 className="text-xs uppercase tracking-wider font-bold text-[#9A4D16] dark:text-[#D9A467]">
                Gợi ý phát triển bản thân
              </h4>
              <p className="text-sm text-[#A47550] dark:text-[#C9A88F] leading-relaxed">
                {singleResult.growthAdvice}
              </p>
            </div>
          </div>

          {/* Mathematical Reduction Trace Accordion */}
          <div className="pt-2 border-t border-[#E8C7A2]/50 dark:border-[#473224]">
            <div className="flex justify-center sm:justify-start">
              <button
                type="button"
                onClick={() => setShowTrace(!showTrace)}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-full border border-[#E8C7A2] dark:border-[#473224] bg-[#F8E3CC] dark:bg-[#1E1611] text-xs font-semibold text-[#9A4D16] dark:text-[#D9A467] hover:bg-[#E8C7A2]/40 dark:hover:bg-[#2F2117] transition-all cursor-pointer shadow-2xs active:scale-95"
              >
                <Info className="w-3.5 h-3.5" />
                <span>{showTrace ? 'Ẩn cách tính' : 'Xem cách tính'}</span>
              </button>
            </div>

            {showTrace && (
              <div className="mt-4 p-5 sm:p-6 bg-[#F8E3CC]/40 dark:bg-[#1E1611] rounded-2xl border border-[#E8C7A2] dark:border-[#473224] space-y-4 animate-fadeIn text-left">
                {/* Header of explanation */}
                <div className="flex items-center justify-between pb-3 border-b border-[#E8C7A2]/60 dark:border-[#473224]">
                  <span className="text-[11px] uppercase tracking-wider font-bold text-[#9A4D16] dark:text-[#D9A467]">
                    Phương pháp tính con số chủ đạo (Pythagoras)
                  </span>
                  <span className="text-xs text-[#A47550] dark:text-[#C9A88F] font-medium">
                    Ngày sinh: {singleResult.breakdown.displayDate}
                  </span>
                </div>

                {/* Step 1 */}
                <div className="space-y-2">
                  <div className="flex items-center gap-2">
                    <span className="w-5 h-5 rounded-full bg-[#C47A32] text-white text-[10px] font-bold flex items-center justify-center shrink-0">
                      1
                    </span>
                    <h5 className="text-xs font-bold uppercase tracking-wider text-[#3D2210] dark:text-[#FAF2F0]">
                      Rút gọn từng thành phần ngày sinh
                    </h5>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-1 pl-7">
                    <div className="p-3 bg-[#FFF4E6] dark:bg-[#291D15] rounded-xl border border-[#E8C7A2]/80 dark:border-[#473224]">
                      <span className="text-[10px] uppercase font-semibold text-[#A47550] dark:text-[#C9A88F] block">
                        Ngày sinh
                      </span>
                      <p className="text-xs font-medium text-[#3D2210] dark:text-[#FAF2F0] mt-0.5">
                        {singleResult.breakdown.dayStepText}
                      </p>
                    </div>
                    <div className="p-3 bg-[#FFF4E6] dark:bg-[#291D15] rounded-xl border border-[#E8C7A2]/80 dark:border-[#473224]">
                      <span className="text-[10px] uppercase font-semibold text-[#A47550] dark:text-[#C9A88F] block">
                        Tháng sinh
                      </span>
                      <p className="text-xs font-medium text-[#3D2210] dark:text-[#FAF2F0] mt-0.5">
                        {singleResult.breakdown.monthStepText}
                      </p>
                    </div>
                    <div className="p-3 bg-[#FFF4E6] dark:bg-[#291D15] rounded-xl border border-[#E8C7A2]/80 dark:border-[#473224]">
                      <span className="text-[10px] uppercase font-semibold text-[#A47550] dark:text-[#C9A88F] block">
                        Năm sinh
                      </span>
                      <p className="text-xs font-medium text-[#3D2210] dark:text-[#FAF2F0] mt-0.5">
                        {singleResult.breakdown.yearStepText}
                      </p>
                    </div>
                  </div>
                </div>

                {/* Step 2 */}
                <div className="space-y-1.5 pt-1">
                  <div className="flex items-center gap-2">
                    <span className="w-5 h-5 rounded-full bg-[#C47A32] text-white text-[10px] font-bold flex items-center justify-center shrink-0">
                      2
                    </span>
                    <h5 className="text-xs font-bold uppercase tracking-wider text-[#3D2210] dark:text-[#FAF2F0]">
                      Cộng tổng 3 thành phần
                    </h5>
                  </div>
                  <div className="pl-7">
                    <div className="p-3 bg-[#FFF4E6] dark:bg-[#291D15] rounded-xl border border-[#E8C7A2]/80 dark:border-[#473224]">
                      <p className="text-xs font-medium text-[#3D2210] dark:text-[#FAF2F0]">
                        {singleResult.breakdown.sumFormula}
                      </p>
                    </div>
                  </div>
                </div>

                {/* Step 3 */}
                <div className="space-y-1.5 pt-1">
                  <div className="flex items-center gap-2">
                    <span className="w-5 h-5 rounded-full bg-[#C47A32] text-white text-[10px] font-bold flex items-center justify-center shrink-0">
                      3
                    </span>
                    <h5 className="text-xs font-bold uppercase tracking-wider text-[#3D2210] dark:text-[#FAF2F0]">
                      Rút gọn về con số chủ đạo
                    </h5>
                  </div>
                  <div className="pl-7 space-y-2">
                    <div className="p-3 bg-[#FFF4E6] dark:bg-[#291D15] rounded-xl border border-[#E8C7A2]/80 dark:border-[#473224]">
                      <p className="text-xs font-medium text-[#3D2210] dark:text-[#FAF2F0]">
                        {singleResult.breakdown.reductionText}
                      </p>
                    </div>
                    {singleResult.breakdown.masterNote && (
                      <div className="p-3 bg-[#F8E3CC] dark:bg-[#332318] rounded-xl border border-[#D9A467] dark:border-[#5C3E29] text-xs text-[#9A4D16] dark:text-[#D9A467] leading-relaxed">
                        {singleResult.breakdown.masterNote}
                      </div>
                    )}
                  </div>
                </div>

                {/* Final Conclusion Box */}
                <div className="pt-2 border-t border-[#E8C7A2]/60 dark:border-[#473224] flex items-center justify-between text-xs">
                  <span className="text-[#A47550] dark:text-[#C9A88F]">Kết quả con số chủ đạo:</span>
                  <span className="font-serif text-sm font-bold text-[#9A4D16] dark:text-[#D9A467]">
                    Số {singleResult.value} — {singleResult.title}
                  </span>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Couple Mode Result */}
      {mode === 'couple' && coupleResult && (
        <div className="bg-[#FFF4E6] dark:bg-[#291D15] rounded-3xl p-6 sm:p-10 border border-[#E8C7A2] dark:border-[#473224] shadow-[0_8px_30px_rgba(196,122,50,0.06)] space-y-8 animate-fadeIn max-w-3xl mx-auto">
          <EntertainmentNotice theme="amber" />
          {/* Header Synergy */}
          <div className="text-center space-y-3 pb-6 border-b border-[#E8C7A2]/50 dark:border-[#473224]">
            {/* The 3 numbers badges */}
            <div className="flex items-center justify-center gap-4 sm:gap-8">
              <div className="text-center">
                <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl bg-[#F8E3CC] dark:bg-[#1E1611] border border-[#E8C7A2] dark:border-[#473224] flex flex-col items-center justify-center mx-auto">
                  <span className="text-[9px] uppercase font-bold text-[#A47550] dark:text-[#C9A88F]">
                    Bạn
                  </span>
                  <span className="font-serif text-2xl sm:text-3xl font-bold text-[#9A4D16] dark:text-[#D9A467]">
                    {coupleResult.person1.value}
                  </span>
                </div>
                <span className="text-[11px] text-[#A47550] dark:text-[#C9A88F] mt-1 block">
                  {coupleResult.person1.title.split(' ')[0]} {coupleResult.person1.title.split(' ')[1] || ''}
                </span>
              </div>

              <div className="text-[#C47A32] font-serif text-2xl font-bold">+</div>

              <div className="text-center">
                <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl bg-[#F8E3CC] dark:bg-[#1E1611] border border-[#E8C7A2] dark:border-[#473224] flex flex-col items-center justify-center mx-auto">
                  <span className="text-[9px] uppercase font-bold text-[#A47550] dark:text-[#C9A88F]">
                    Người Ấy
                  </span>
                  <span className="font-serif text-2xl sm:text-3xl font-bold text-[#9A4D16] dark:text-[#D9A467]">
                    {coupleResult.person2.value}
                  </span>
                </div>
                <span className="text-[11px] text-[#A47550] dark:text-[#C9A88F] mt-1 block">
                  {coupleResult.person2.title.split(' ')[0]} {coupleResult.person2.title.split(' ')[1] || ''}
                </span>
              </div>

              <div className="text-[#9A4D16] font-serif text-2xl font-bold">=</div>

              {/* Combined Synergy Badge */}
              <div className="text-center">
                <div className="w-18 h-18 sm:w-22 sm:h-22 rounded-2xl bg-[#C47A32] text-white flex flex-col items-center justify-center mx-auto shadow-md">
                  <span className="text-[9px] uppercase font-bold text-white/80 tracking-wider">
                    Gắn Kết
                  </span>
                  <span className="font-serif text-3xl sm:text-4xl font-bold text-white">
                    {coupleResult.synergyNumber}
                  </span>
                </div>
                <span className="text-[11px] font-bold text-[#9A4D16] dark:text-[#D9A467] mt-1 block">
                  Con Số Hòa Hợp
                </span>
              </div>
            </div>

            <div className="pt-2">
              <h3 className="font-serif text-2xl sm:text-3xl text-[#9A4D16] dark:text-[#F5D2B8] font-bold">
                {coupleResult.synergyTitle}
              </h3>
              <p className="text-sm text-[#A47550] dark:text-[#C9A88F] max-w-lg mx-auto leading-relaxed">
                {coupleResult.synergyDescription}
              </p>
            </div>
          </div>

          {/* Deep Synergy Analysis */}
          <div className="space-y-4 text-left">
            <div className="bg-[#F8E3CC]/50 dark:bg-[#1E1611] p-5 rounded-2xl border border-[#E8C7A2]/60 dark:border-[#473224] space-y-1">
              <h4 className="text-xs uppercase tracking-wider font-bold text-[#9A4D16] dark:text-[#D9A467]">
                Điểm mạnh khi hai người bên nhau
              </h4>
              <p className="text-sm text-[#3D2210] dark:text-[#FAF2F0] leading-relaxed">
                {coupleResult.strengths}
              </p>
            </div>

            <div className="bg-[#F8E3CC]/50 dark:bg-[#1E1611] p-5 rounded-2xl border border-[#E8C7A2]/60 dark:border-[#473224] space-y-1">
              <h4 className="text-xs uppercase tracking-wider font-bold text-[#9A4D16] dark:text-[#D9A467]">
                Điểm khác biệt cần thấu hiểu & dung hòa
              </h4>
              <p className="text-sm text-[#A47550] dark:text-[#C9A88F] leading-relaxed">
                {coupleResult.frictionPoints}
              </p>
            </div>

            <div className="bg-[#F8E3CC]/50 dark:bg-[#1E1611] p-5 rounded-2xl border border-[#E8C7A2]/60 dark:border-[#473224] space-y-1">
              <h4 className="text-xs uppercase tracking-wider font-bold text-[#9A4D16] dark:text-[#D9A467]">
                Lời khuyên giao tiếp & lắng nghe
              </h4>
              <p className="text-sm text-[#A47550] dark:text-[#C9A88F] leading-relaxed">
                {coupleResult.communicationTip}
              </p>
            </div>

            {/* Date night idea tailored */}
            <div className="bg-[#F8E3CC] dark:bg-[#332318] p-5 rounded-2xl border border-[#D9A467] dark:border-[#5C3E29] space-y-1">
              <h4 className="text-xs uppercase tracking-wider font-bold text-[#9A4D16] dark:text-[#D9A467]">
                Gợi ý buổi hẹn hò lý tưởng cho cặp đôi
              </h4>
              <p className="text-sm text-[#3D2210] dark:text-[#FAF2F0] leading-relaxed">
                {coupleResult.dateSuggestion}
              </p>
            </div>
          </div>

          {/* Trace steps */}
          <div className="pt-2 border-t border-[#E8C7A2]/50 dark:border-[#473224]">
            <div className="flex justify-center sm:justify-start">
              <button
                type="button"
                onClick={() => setShowTrace(!showTrace)}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-full border border-[#E8C7A2] dark:border-[#473224] bg-[#F8E3CC] dark:bg-[#1E1611] text-xs font-semibold text-[#9A4D16] dark:text-[#D9A467] hover:bg-[#E8C7A2]/40 dark:hover:bg-[#2F2117] transition-all cursor-pointer shadow-2xs active:scale-95"
              >
                <Info className="w-3.5 h-3.5" />
                <span>{showTrace ? 'Ẩn cách tính' : 'Xem cách tính'}</span>
              </button>
            </div>

            {showTrace && (
              <div className="mt-4 p-5 sm:p-6 bg-[#F8E3CC]/40 dark:bg-[#1E1611] rounded-2xl border border-[#E8C7A2] dark:border-[#473224] space-y-4 animate-fadeIn text-left">
                {/* Header of explanation */}
                <div className="flex items-center justify-between pb-3 border-b border-[#E8C7A2]/60 dark:border-[#473224]">
                  <span className="text-[11px] uppercase tracking-wider font-bold text-[#9A4D16] dark:text-[#D9A467]">
                    Phương pháp tính con số hòa hợp cặp đôi (Pythagoras)
                  </span>
                  <span className="text-xs text-[#A47550] dark:text-[#C9A88F] font-medium">
                    Phân tích kết hợp
                  </span>
                </div>

                {/* Step 1 */}
                <div className="space-y-2">
                  <div className="flex items-center gap-2">
                    <span className="w-5 h-5 rounded-full bg-[#C47A32] text-white text-[10px] font-bold flex items-center justify-center shrink-0">
                      1
                    </span>
                    <h5 className="text-xs font-bold uppercase tracking-wider text-[#3D2210] dark:text-[#FAF2F0]">
                      Xác định con số chủ đạo của từng người
                    </h5>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1 pl-7">
                    <div className="p-3 bg-[#FFF4E6] dark:bg-[#291D15] rounded-xl border border-[#E8C7A2]/80 dark:border-[#473224]">
                      <span className="text-[10px] uppercase font-semibold text-[#A47550] dark:text-[#C9A88F] block">
                        Bạn (sinh ngày {coupleResult.synergyBreakdown.person1Date})
                      </span>
                      <p className="text-xs font-medium text-[#3D2210] dark:text-[#FAF2F0] mt-0.5">
                        Con số chủ đạo: <strong className="text-[#9A4D16] dark:text-[#D9A467] font-bold">{coupleResult.synergyBreakdown.person1Number}</strong> ({coupleResult.synergyBreakdown.person1Title})
                      </p>
                    </div>
                    <div className="p-3 bg-[#FFF4E6] dark:bg-[#291D15] rounded-xl border border-[#E8C7A2]/80 dark:border-[#473224]">
                      <span className="text-[10px] uppercase font-semibold text-[#A47550] dark:text-[#C9A88F] block">
                        Người ấy (sinh ngày {coupleResult.synergyBreakdown.person2Date})
                      </span>
                      <p className="text-xs font-medium text-[#3D2210] dark:text-[#FAF2F0] mt-0.5">
                        Con số chủ đạo: <strong className="text-[#9A4D16] dark:text-[#D9A467] font-bold">{coupleResult.synergyBreakdown.person2Number}</strong> ({coupleResult.synergyBreakdown.person2Title})
                      </p>
                    </div>
                  </div>
                </div>

                {/* Step 2 */}
                <div className="space-y-1.5 pt-1">
                  <div className="flex items-center gap-2">
                    <span className="w-5 h-5 rounded-full bg-[#C47A32] text-white text-[10px] font-bold flex items-center justify-center shrink-0">
                      2
                    </span>
                    <h5 className="text-xs font-bold uppercase tracking-wider text-[#3D2210] dark:text-[#FAF2F0]">
                      Tổng hợp năng lượng gắn kết
                    </h5>
                  </div>
                  <div className="pl-7">
                    <div className="p-3 bg-[#FFF4E6] dark:bg-[#291D15] rounded-xl border border-[#E8C7A2]/80 dark:border-[#473224]">
                      <p className="text-xs font-medium text-[#3D2210] dark:text-[#FAF2F0]">
                        {coupleResult.synergyBreakdown.sumFormula}
                      </p>
                    </div>
                  </div>
                </div>

                {/* Step 3 */}
                <div className="space-y-1.5 pt-1">
                  <div className="flex items-center gap-2">
                    <span className="w-5 h-5 rounded-full bg-[#C47A32] text-white text-[10px] font-bold flex items-center justify-center shrink-0">
                      3
                    </span>
                    <h5 className="text-xs font-bold uppercase tracking-wider text-[#3D2210] dark:text-[#FAF2F0]">
                      Rút gọn về con số hòa hợp
                    </h5>
                  </div>
                  <div className="pl-7 space-y-2">
                    <div className="p-3 bg-[#FFF4E6] dark:bg-[#291D15] rounded-xl border border-[#E8C7A2]/80 dark:border-[#473224]">
                      <p className="text-xs font-medium text-[#3D2210] dark:text-[#FAF2F0]">
                        {coupleResult.synergyBreakdown.reductionText}
                      </p>
                    </div>
                    {coupleResult.synergyBreakdown.masterNote && (
                      <div className="p-3 bg-[#F8E3CC] dark:bg-[#332318] rounded-xl border border-[#D9A467] dark:border-[#5C3E29] text-xs text-[#9A4D16] dark:text-[#D9A467] leading-relaxed">
                        {coupleResult.synergyBreakdown.masterNote}
                      </div>
                    )}
                  </div>
                </div>

                {/* Final Conclusion Box */}
                <div className="pt-2 border-t border-[#E8C7A2]/60 dark:border-[#473224] flex items-center justify-between text-xs">
                  <span className="text-[#A47550] dark:text-[#C9A88F]">Con số gắn kết của hai người:</span>
                  <span className="font-serif text-sm font-bold text-[#9A4D16] dark:text-[#D9A467]">
                    Số {coupleResult.synergyNumber} — {coupleResult.synergyTitle}
                  </span>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Privacy & Methodology Assurance */}
      <div className="text-center max-w-xl mx-auto pt-2 pb-6 text-xs text-[#A47550] dark:text-[#C9A88F] leading-relaxed">
        <p>
          Thần số học cung cấp lăng kính gợi ý để thấu hiểu năng lượng tâm lý. Dữ liệu ngày sinh chỉ được tính toán tạm thời trên trình duyệt của bạn và hoàn toàn không lưu trữ hay gửi về máy chủ.
        </p>
      </div>
    </div>
  );
};
